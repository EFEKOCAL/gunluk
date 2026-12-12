// Strava webhook'u. JWT doğrulaması KAPALI (Strava çağırır; config.toml'da verify_jwt = false).
// Uç kimliksizdir: olaylara güvenilmez, her olay Strava API'sinden teyit edilir.
import {
  adminClient,
  getAccessToken,
  saveActivityDetail,
  saveActivityZones,
  stravaGet,
  StravaError,
  tokenRequest,
  type TokenRow,
} from '../_shared/strava.ts'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const plain = (body: string, status = 200) => new Response(body, { status })
const validId = (x: unknown) => typeof x === 'number' && Number.isSafeInteger(x) && x > 0

// deno-lint-ignore no-explicit-any
async function handle(ev: any) {
  const db = adminClient()
  const { data } = await db.from('strava_tokens').select('*').eq('athlete_id', ev.owner_id).maybeSingle()
  if (!data) return // bizim kullanıcımız değil
  const row = data as TokenRow

  if (ev.object_type === 'activity') {
    const token = await getAccessToken(db, row)
    if (ev.aspect_type === 'delete') {
      // Silmeden önce teyit: aktivite hâlâ erişilebiliyorsa silme olayı sahte.
      try {
        await stravaGet(`/activities/${ev.object_id}`, token)
        return
      } catch (e) {
        if (!(e instanceof StravaError) || (e.upstream !== 404 && e.upstream !== 403)) throw e
      }
      await db.from('activities').delete().eq('id', ev.object_id).eq('user_id', row.user_id)
    } else {
      const saved = await saveActivityDetail(db, row, token, ev.object_id)
      if (saved) {
        try {
          await saveActivityZones(db, row, token, ev.object_id)
        } catch (e) {
          console.error('nabız bölgeleri alınamadı', ev.object_id, e)
        }
      }
    }
  } else if (ev.object_type === 'athlete' && ev.aspect_type === 'update' && String(ev.updates?.authorized) === 'false') {
    // Yetki gerçekten geri alındı mı? Token (gerekirse yenilemeyle) artık geçersizse tokenları sil.
    let revoked = false
    try {
      if (row.expires_at - Math.floor(Date.now() / 1000) > 60) {
        await stravaGet('/athlete', row.access_token)
      } else {
        await tokenRequest({ grant_type: 'refresh_token', refresh_token: row.refresh_token })
      }
    } catch (e) {
      revoked = e instanceof StravaError && (e.upstream === 401 || e.upstream === 400)
    }
    if (revoked) await db.from('strava_tokens').delete().eq('user_id', row.user_id)
  }
}

Deno.serve(async (req) => {
  // Abonelik doğrulaması
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams
    const verify = Deno.env.get('STRAVA_VERIFY_TOKEN')
    if (verify && q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === verify) {
      return new Response(JSON.stringify({ 'hub.challenge': q.get('hub.challenge') }), {
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return plain('Forbidden', 403)
  }
  if (req.method !== 'POST') return plain('ok')

  // Strava 2 sn içinde 200 bekler: hızlı doğrulamalar burada, asıl iş arka planda.
  try {
    // Fail-closed: abonelik kimliği tanımlı değilse olay işlenmez. 200 döner ki Strava yeniden denemesin.
    const subId = Deno.env.get('STRAVA_SUBSCRIPTION_ID')
    if (!subId) {
      console.error('STRAVA_SUBSCRIPTION_ID tanımlı değil: olay işlenmedi')
      return plain('ok')
    }
    const ev = await req.json()
    if (String(ev?.subscription_id) !== subId) return plain('ok')
    if (!validId(ev?.object_id) || !validId(ev?.owner_id)) return plain('ok')
    EdgeRuntime.waitUntil(handle(ev).catch((e) => console.error('webhook hatası', e)))
  } catch (e) {
    console.error('webhook hatası', e)
  }
  return plain('ok')
})
