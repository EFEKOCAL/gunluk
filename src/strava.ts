// Strava: tipler, edge function çağrısı, spor türü adları ve biçim yardımcıları.
import { supabase } from './supabase'

export type Activity = {
  id: number
  name: string | null
  sport_type: string
  start_date_local: string // yerel saat, 'YYYY-MM-DDTHH:MM:SS'
  distance_m: number | null
  moving_time_s: number | null
  avg_speed: number | null
  avg_hr: number | null
  calories: number | null
  elevation_gain_m: number | null
  hr_zones: { min: number; max: number; time: number }[] | null // null: alınmadı; []: veri yok
  gym?: Record<string, { w: number; set: number; zor: boolean }> // yalnızca gymlaBirlestir ekler: gym defterindeki bölgeler (src/gym.ts GymYuk)
}

export const ACTIVITY_COLUMNS = 'id,name,sport_type,start_date_local,distance_m,moving_time_s,avg_speed,avg_hr,calories,elevation_gain_m,hr_zones'

export function toActivity(r: Record<string, unknown>): Activity {
  const n = (v: unknown) => (v == null ? null : Number(v))
  return {
    id: Number(r.id),
    name: (r.name as string | null) ?? null,
    sport_type: String(r.sport_type),
    start_date_local: String(r.start_date_local),
    distance_m: n(r.distance_m),
    moving_time_s: n(r.moving_time_s),
    avg_speed: n(r.avg_speed),
    avg_hr: n(r.avg_hr),
    calories: n(r.calories),
    elevation_gain_m: n(r.elevation_gain_m),
    hr_zones: Array.isArray(r.hr_zones)
      ? r.hr_zones.map((z: { min?: unknown; max?: unknown; time?: unknown }) => ({ min: Number(z?.min), max: Number(z?.max), time: Number(z?.time) || 0 }))
      : null,
  }
}

// start_date_local zaten yerel: gün 'YYYY-MM-DD' kısmıdır (toISOString kullanılmaz).
export const activityDate = (a: Activity) => a.start_date_local.slice(0, 10)

const NAMES: Record<string, string> = {
  Run: 'Koşu', TrailRun: 'Patika koşusu', VirtualRun: 'Sanal koşu', Ride: 'Bisiklet', VirtualRide: 'Sanal bisiklet',
  Swim: 'Yüzme', Walk: 'Yürüyüş', Hike: 'Doğa yürüyüşü', WeightTraining: 'Ağırlık', Workout: 'Antrenman', Yoga: 'Yoga',
  EBikeRide: 'Elektrikli bisiklet', EMountainBikeRide: 'Elektrikli dağ bisikleti', MountainBikeRide: 'Dağ bisikleti',
  GravelRide: 'Gravel bisiklet', AlpineSki: 'Kayak', NordicSki: 'Kuzey disiplini kayak', BackcountrySki: 'Dağ kayağı',
  Snowboard: 'Snowboard', Rowing: 'Kürek', Elliptical: 'Eliptik', StairStepper: 'Merdiven', Crossfit: 'Crossfit',
  RockClimbing: 'Tırmanış', IceSkate: 'Buz pateni', InlineSkate: 'Paten', Kayaking: 'Kano', Soccer: 'Futbol',
  Tennis: 'Tenis', Badminton: 'Badminton', TableTennis: 'Masa tenisi', Pilates: 'Pilates', Golf: 'Golf',
  Basketball: 'Basketbol', Volleyball: 'Voleybol', Padel: 'Padel', Pickleball: 'Pickleball', Squash: 'Squash', Racquetball: 'Raketbol',
  Cricket: 'Kriket', Dance: 'Dans', HighIntensityIntervalTraining: 'HIIT', HybridRacing: 'Hibrit yarış', PhysicalTherapy: 'Fizik tedavi',
  Snowshoe: 'Kar ayakkabısı', RollerSki: 'Tekerlekli kayak', Skateboard: 'Kaykay', Canoeing: 'Kanoe', StandUpPaddling: 'Ayakta kürek',
  Surfing: 'Sörf', Kitesurf: 'Uçurtma sörfü', Windsurf: 'Rüzgâr sörfü', Sail: 'Yelken', Handcycle: 'El bisikleti', Wheelchair: 'Tekerlekli sandalye',
  Velomobile: 'Velomobil', VirtualRow: 'Sanal kürek',
}
export const sportLabel = (t: string) => NAMES[t] ?? t

// Tempo (dk/km) gösterilen türler; hız (km/sa) gösterilen türler. Diğerlerinde ikinci grafik yok.
export const PACE_TYPES = ['Run', 'TrailRun', 'VirtualRun', 'Walk', 'Hike']
export const SPEED_TYPES = ['Ride', 'VirtualRide', 'EBikeRide', 'MountainBikeRide', 'GravelRide']

const num = (n: number, d = 0) => n.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d })

export const fmtKm = (m: number) => `${num(m / 1000, 1)} km`

// dk/km (ondalık) → "5:30"
export function fmtPace(minPerKm: number): string {
  let m = Math.floor(minPerKm)
  let s = Math.round((minPerKm - m) * 60)
  if (s === 60) { m += 1; s = 0 }
  return `${m}:${String(s).padStart(2, '0')}`
}

// 100 m altındaki (ör. elle girilmiş, mesafesiz) aktivitelerde tempo/hız anlamsız: gösterilmez.
const hasDist = (a: Activity) => (a.distance_m ?? 0) >= 100
export const paceOf = (a: Activity) => (hasDist(a) && a.avg_speed && a.avg_speed > 0 ? 1000 / a.avg_speed / 60 : null)
export const kmhOf = (a: Activity) => (hasDist(a) && a.avg_speed && a.avg_speed > 0 ? a.avg_speed * 3.6 : null)

export const stravaClientId = import.meta.env.VITE_STRAVA_CLIENT_ID as string | undefined

// Strava bu adrese ?code=…&scope=…&state=strava ile döner (hash'ten önce).
export const redirectUri = () => window.location.origin + import.meta.env.BASE_URL

export const STATE_KEY = 'strava_oauth_state'

// Her bağlama denemesi için rastgele state (CSRF); dönüşte birebir eşleşmesi gerekir.
export function connectUrl(): string {
  const state = crypto.randomUUID()
  sessionStorage.setItem(STATE_KEY, state)
  const q = new URLSearchParams({
    client_id: stravaClientId ?? '',
    response_type: 'code',
    redirect_uri: redirectUri(),
    approval_prompt: 'auto',
    scope: 'read,activity:read_all',
    state,
  })
  return `https://www.strava.com/oauth/authorize?${q}`
}

export type StravaStatus = { connected: boolean; athlete_id: number | null; last_sync: string | null }

// Bağlı mı bilgisi veritabanındaki strava_status() fonksiyonundan gelir (tek satır). sync/exchange/disconnect edge function'da kalır.
export async function fetchStravaStatus(): Promise<StravaStatus> {
  const { data, error } = await supabase.rpc('strava_status')
  if (error) throw new Error(error.message)
  const r = (Array.isArray(data) ? data[0] : data) as { connected?: boolean; athlete_id?: number | string | null; last_sync?: string | null } | null | undefined
  return {
    connected: Boolean(r?.connected),
    athlete_id: r?.athlete_id == null ? null : Number(r.athlete_id),
    last_sync: r?.last_sync ?? null,
  }
}

export async function callStrava<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('strava-auth', { body })
  if (error) {
    let msg = error.message
    const ctx = (error as { context?: unknown }).context
    if (ctx instanceof Response) {
      try {
        const j = await ctx.json()
        if (j?.error) msg = String(j.error)
      } catch { /* gövde JSON değil */ }
    }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(String(data.error))
  return data as T
}
