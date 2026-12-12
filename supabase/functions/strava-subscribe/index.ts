// Tek seferlik kurulum: Strava webhook aboneliğini listeler / oluşturur. JWT doğrulaması açık.
// Çağrı: body {action:'list'} ya da {action:'create'} (varsayılan create; abonelik varsa yenisini oluşturmaz).
import { adminClient, corsHeaders, json } from '../_shared/strava.ts'

const URL_ = 'https://www.strava.com/api/v3/push_subscriptions'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    // Yalnızca yönetici kullanıcı (anon key'le ya da başka kullanıcıyla çağrılamaz).
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: u, error: ue } = await adminClient().auth.getUser(jwt)
    if (ue || !u.user) return json({ error: 'Oturum geçersiz' }, 401)
    const admin = Deno.env.get('STRAVA_ADMIN_USER_ID')
    if (!admin || u.user.id !== admin) return json({ error: 'Yetkin yok' }, 403)

    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {}
    const clientId = Deno.env.get('STRAVA_CLIENT_ID') ?? ''
    const clientSecret = Deno.env.get('STRAVA_CLIENT_SECRET') ?? ''
    const auth = new URLSearchParams({ client_id: clientId, client_secret: clientSecret })

    const listRes = await fetch(`${URL_}?${auth}`)
    const existing = await listRes.json().catch(() => null)
    if (!listRes.ok) return json({ error: 'Abonelikler listelenemedi', status: listRes.status, detail: existing }, 502)
    if (body.action === 'list' || (Array.isArray(existing) && existing.length > 0)) {
      return json({ subscriptions: existing, created: false })
    }

    const res = await fetch(URL_, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        callback_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/strava-webhook`,
        verify_token: Deno.env.get('STRAVA_VERIFY_TOKEN') ?? '',
      }),
    })
    const created = await res.json().catch(() => null)
    if (!res.ok) return json({ error: 'Abonelik oluşturulamadı', status: res.status, detail: created }, 502)
    return json({ subscription: created, created: true })
  } catch (e) {
    console.error(e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
