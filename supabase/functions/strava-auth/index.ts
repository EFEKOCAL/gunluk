// Strava bağlantısı: durum, kod değişimi (bağlama + geçmiş aktarma), eşitleme, bağlantıyı kesme.
// JWT doğrulaması açık; tarayıcıdan supabase.functions.invoke ile çağrılır.
import {
  adminClient,
  corsHeaders,
  getAccessToken,
  json,
  StravaError,
  syncActivities,
  tokenRequest,
  type TokenRow,
} from '../_shared/strava.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const db = adminClient()
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: u, error: ue } = await db.auth.getUser(jwt)
    if (ue || !u.user) return json({ error: 'Oturum geçersiz' }, 401)
    const userId = u.user.id

    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {}
    const action: string = body.action ?? 'status'

    const { data: row } = await db.from('strava_tokens').select('*').eq('user_id', userId).maybeSingle()

    if (action === 'status') {
      return json({ connected: Boolean(row), athlete_id: row?.athlete_id ?? null, last_sync: row?.last_sync ?? null })
    }

    if (action === 'exchange') {
      const { code, redirect_uri, scope } = body
      if (!code || typeof code !== 'string') return json({ error: 'code eksik' }, 400)
      // Strava kapsamı token yanıtında değil, yönlendirme adresinde (scope=) döner; ön yüz iletir.
      if (!String(scope ?? '').includes('activity:read')) {
        return json({ error: 'Aktiviteleri okuma izni verilmedi (activity:read gerekli).' }, 400)
      }
      const t = await tokenRequest({
        grant_type: 'authorization_code',
        code,
        ...(redirect_uri ? { redirect_uri: String(redirect_uri) } : {}),
      })
      const tokens: TokenRow = {
        user_id: userId,
        athlete_id: t.athlete.id,
        access_token: t.access_token,
        refresh_token: t.refresh_token,
        expires_at: t.expires_at,
        scope: String(scope),
        last_sync: null,
      }
      const { error } = await db.from('strava_tokens').upsert(tokens, { onConflict: 'user_id' })
      if (error) {
        if (error.code === '23505') return json({ error: 'Bu Strava hesabı başka bir Günlük hesabına bağlı.' }, 409)
        return json({ error: 'Bağlantı kaydedilemedi: ' + error.message }, 500)
      }
      // İlk eşitlemede detay isteklerini sınırla; kalanı sonraki eşitlemelerde tamamlanır.
      const r = await syncActivities(db, tokens, true, 20)
      return json({ imported: r.imported, details: r.details })
    }

    if (action === 'sync') {
      if (!row) return json({ error: 'Strava bağlı değil' }, 400)
      const r = await syncActivities(db, row as TokenRow, Boolean(body.full))
      return json(r)
    }

    if (action === 'disconnect') {
      let revoked = !row
      if (row) {
        // Taze token'la Strava yetkisini kaldır; olmazsa yine de yerel kaydı sil.
        try {
          const token = await getAccessToken(db, row as TokenRow)
          const res = await fetch('https://www.strava.com/oauth/deauthorize', {
            method: 'POST',
            body: new URLSearchParams({ access_token: token }),
          })
          revoked = res.ok
        } catch (e) {
          console.error('deauthorize', e)
        }
        await db.from('strava_tokens').delete().eq('user_id', userId)
      }
      if (body.delete_activities === true) await db.from('activities').delete().eq('user_id', userId)
      return json({ ok: true, strava_revoked: revoked })
    }

    return json({ error: 'Bilinmeyen işlem' }, 400)
  } catch (e) {
    console.error(e)
    const status = e instanceof StravaError ? e.status : 500
    return json({ error: e instanceof Error ? e.message : String(e) }, status)
  }
})
