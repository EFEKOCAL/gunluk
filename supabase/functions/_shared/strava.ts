// Strava edge function'ları için ortak kod (Deno).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// Service role istemcisi: RLS'i aşar, yalnızca sunucuda kullanılır.
export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export class StravaError extends Error {
  status: number
  upstream: number | null // Strava'nın döndüğü gerçek HTTP durumu (varsa)
  constructor(message: string, status = 500, upstream: number | null = null) {
    super(message)
    this.status = status
    this.upstream = upstream
  }
}

export type TokenRow = {
  user_id: string
  athlete_id: number
  access_token: string
  refresh_token: string
  expires_at: number
  scope: string | null
  last_sync: string | null
}

// deno-lint-ignore no-explicit-any
type Json = any

export async function tokenRequest(params: Record<string, string>): Promise<Json> {
  const res = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: Deno.env.get('STRAVA_CLIENT_ID') ?? '',
      client_secret: Deno.env.get('STRAVA_CLIENT_SECRET') ?? '',
      ...params,
    }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new StravaError(`Strava token isteği başarısız (${res.status}): ${body?.message ?? ''}`, 502, res.status)
  return body
}

// Süresi 60 sn içinde dolacaksa yeniler ve tabloya yazar.
export async function getAccessToken(db: SupabaseClient, row: TokenRow): Promise<string> {
  if (row.expires_at - Math.floor(Date.now() / 1000) > 60) return row.access_token
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: row.refresh_token })
  // Eşzamanlı yenilemede yalnızca biri kazanır: güncelleme eski refresh_token koşuluna bağlı.
  const { data: updated, error } = await db
    .from('strava_tokens')
    .update({ access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at })
    .eq('user_id', row.user_id)
    .eq('refresh_token', row.refresh_token)
    .select('user_id')
  if (error) throw new StravaError('Token kaydedilemedi: ' + error.message)
  if (!updated?.length) {
    // Başka bir istek önce yeniledi: oradaki güncel token'ı kullan.
    const { data: fresh } = await db.from('strava_tokens').select('*').eq('user_id', row.user_id).maybeSingle()
    if (!fresh) throw new StravaError('Strava bağlı değil', 400)
    Object.assign(row, fresh)
    return fresh.access_token
  }
  row.access_token = t.access_token
  row.refresh_token = t.refresh_token
  row.expires_at = t.expires_at
  return t.access_token
}

export async function stravaGet(path: string, token: string, params: Record<string, string> = {}): Promise<Json> {
  const qs = new URLSearchParams(params).toString()
  const res = await fetch(`https://www.strava.com/api/v3${path}${qs ? '?' + qs : ''}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (res.status === 429) throw new StravaError('Strava istek sınırı aşıldı; 15 dakika sonra tekrar dene.', 429, 429)
  if (res.status === 401) throw new StravaError('Strava yetkisi geçersiz; bağlantıyı yeniden kur.', 401, 401)
  if (!res.ok) throw new StravaError(`Strava isteği başarısız (${res.status}): ${await res.text()}`, 502, res.status)
  return await res.json()
}

// Strava aktivitesi (özet ya da detay) → activities satırı.
// Özet satırlarda calories anahtarı yok: upsert mevcut kaloriyi ezmez.
export function toActivityRow(userId: string, a: Json, detail = false): Record<string, unknown> {
  const { map: _map, ...raw } = a
  const row: Record<string, unknown> = {
    id: a.id,
    user_id: userId,
    name: a.name ?? null,
    sport_type: a.sport_type ?? a.type ?? 'Workout',
    start_date: a.start_date,
    // Strava yerel saati sonuna "Z" koyar ama değer yereldir; timestamp (saat dilimsiz) sütununa Z'siz yazılır.
    start_date_local: String(a.start_date_local).replace(/Z$/, ''),
    distance_m: a.distance ?? null,
    moving_time_s: a.moving_time ?? null,
    elapsed_time_s: a.elapsed_time ?? null,
    elevation_gain_m: a.total_elevation_gain ?? null,
    avg_speed: a.average_speed ?? null,
    avg_hr: a.average_heartrate ?? null,
    max_hr: a.max_heartrate ?? null,
    kilojoules: a.kilojoules ?? null,
    raw,
    updated_at: new Date().toISOString(),
  }
  if (detail) row.calories = a.calories ?? null
  return row
}

// Aynı id'li satır başka bir kullanıcıya aitse o satır yazılmaz (başkasının verisi ezilmesin).
// Döner: veritabanında daha önce olmayan (yeni) satır sayısı.
export async function upsertActivities(db: SupabaseClient, rows: Record<string, unknown>[]): Promise<number> {
  if (!rows.length) return 0
  const { data: existing, error: e1 } = await db.from('activities').select('id,user_id').in('id', rows.map((r) => r.id))
  if (e1) throw new StravaError('Aktiviteler kontrol edilemedi: ' + e1.message)
  const owned = new Map((existing ?? []).map((x: Json) => [Number(x.id), x.user_id]))
  rows = rows.filter((r) => {
    const owner = owned.get(Number(r.id))
    return owner === undefined || owner === r.user_id
  })
  if (!rows.length) return 0
  const added = rows.filter((r) => !owned.has(Number(r.id))).length
  const { error } = await db.from('activities').upsert(rows, { onConflict: 'id' })
  if (error) throw new StravaError('Aktiviteler kaydedilemedi: ' + error.message)
  return added
}

// Detay ucundan çeker; aktivite bu Strava sporcusuna ait değilse yazmaz. Yazıldıysa true.
export async function saveActivityDetail(db: SupabaseClient, row: TokenRow, token: string, id: number): Promise<boolean> {
  const a = await stravaGet(`/activities/${id}`, token)
  if (Number(a?.athlete?.id) !== Number(row.athlete_id)) return false
  await upsertActivities(db, [toActivityRow(row.user_id, a, true)])
  return true
}

// Nabız bölgelerini /activities/{id}/zones ucundan çeker ve activities.hr_zones'a yazar. Yazıldıysa true.
// Uç abonelik özelliği olabilir: 402/403/404'te [] yazılır (tekrar denenmesin). 429 ve 401 yukarı fırlatılır.
export async function saveActivityZones(db: SupabaseClient, row: TokenRow, token: string, id: number): Promise<boolean> {
  let zones: { min: number; max: number; time: number }[] = []
  try {
    const data = await stravaGet(`/activities/${id}/zones`, token)
    const hr = Array.isArray(data) ? data.find((z: Json) => z?.type === 'heartrate') : null
    if (Array.isArray(hr?.distribution_buckets)) {
      zones = hr.distribution_buckets.map((b: Json) => ({ min: Number(b.min), max: Number(b.max), time: Number(b.time) || 0 }))
    }
  } catch (e) {
    if (!(e instanceof StravaError) || (e.upstream !== 402 && e.upstream !== 403 && e.upstream !== 404)) throw e
  }
  const { error } = await db.from('activities').update({ hr_zones: zones }).eq('id', id).eq('user_id', row.user_id)
  if (error) throw new StravaError('Nabız bölgeleri kaydedilemedi: ' + error.message)
  return true
}

const MAX_DETAILS = 60
const MAX_ZONES = 40
const DETAIL_DAYS = 42

// full: tüm geçmiş; değilse last_sync − 2 gün sonrası. Ardından son 42 günün kalorisiz aktiviteleri için detay çekilir
// (maxDetails kadar; kalanı sonraki eşitlemelerde).
// Ardından nabzı olup bölgeleri henüz alınmamış, en yeniden eskiye maxZones aktivite için nabız bölgeleri çekilir (tarih sınırı yok).
export async function syncActivities(db: SupabaseClient, row: TokenRow, full: boolean, maxDetails = MAX_DETAILS, maxZones = MAX_ZONES) {
  const token = await getAccessToken(db, row)
  const params: Record<string, string> = { per_page: '200' }
  if (!full && row.last_sync) params.after = String(Math.floor(new Date(row.last_sync).getTime() / 1000) - 2 * 86400)

  let imported = 0
  let added = 0 // veritabanında olmayan yeni aktiviteler (güvenlik payı yüzünden yeniden gelenler sayılmaz)
  for (let page = 1; page <= 50; page++) {
    let list: Json[]
    try {
      list = await stravaGet('/athlete/activities', token, { ...params, page: String(page) })
    } catch (e) {
      // Strava son sayfadan sonrasını bazen boş liste yerine 404 ile bitiriyor: listenin sonu say.
      if (page > 1 && e instanceof StravaError && e.upstream === 404) break
      throw e
    }
    added += await upsertActivities(db, list.map((a: Json) => toActivityRow(row.user_id, a)))
    imported += list.length
    if (list.length === 0) break
  }

  let details = 0
  const since = new Date(Date.now() - DETAIL_DAYS * 86400000).toISOString()
  const { data: missing } = await db
    .from('activities')
    .select('id')
    .eq('user_id', row.user_id)
    .is('calories', null)
    .gte('start_date', since)
    .order('start_date', { ascending: false })
    .limit(maxDetails)
  let rateLimited = false
  for (const m of missing ?? []) {
    try {
      if (await saveActivityDetail(db, row, token, m.id)) details++
    } catch (e) {
      console.error('detay alınamadı', m.id, e)
      if (e instanceof StravaError && e.upstream === 429) {
        rateLimited = true
        break
      }
    }
  }

  let zones = 0
  if (!rateLimited && maxZones > 0) {
    const { data: noZones } = await db
      .from('activities')
      .select('id')
      .eq('user_id', row.user_id)
      .not('avg_hr', 'is', null)
      .is('hr_zones', null)
      .order('start_date', { ascending: false })
      .limit(maxZones)
    for (const m of noZones ?? []) {
      try {
        if (await saveActivityZones(db, row, token, m.id)) zones++
      } catch (e) {
        console.error('nabız bölgeleri alınamadı', m.id, e)
        if (e instanceof StravaError && e.upstream === 429) break
      }
    }
  }

  await db.from('strava_tokens').update({ last_sync: new Date().toISOString() }).eq('user_id', row.user_id)
  return { imported, added, details, zones }
}
