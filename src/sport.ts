// Spor: antrenman yükü/form, yoğunluk dağılımı, DSÖ ve koşu hesapları (saf; React yok).
import { addDays, daysBetween, todayStr, weekStart } from './date'
import { activityDate, type Activity } from './strava'

type Zones = NonNullable<Activity['hr_zones']>

// Bölge sınırları: bölge verisi olan en yeni aktiviteden (acts en yeniden eskiye sıralı).
export function zoneBounds(acts: Activity[]): Zones | null {
  return acts.find((a) => a.hr_zones && a.hr_zones.length >= 5)?.hr_zones ?? null
}

function zoneOfHr(hr: number, bounds: Zones): number {
  for (let i = 0; i < 5; i++) if (hr >= bounds[i].min && (bounds[i].max < 0 || hr < bounds[i].max)) return i
  return hr < bounds[0].min ? 0 : 4
}

// Aktivitenin bölge başına saniyesi. Bölge yoksa avg_hr'nin bölgesine tüm süre yazılır (yaklaşık). Hiçbiri yoksa null.
export function zoneSecs(a: Activity, bounds: Zones | null): number[] | null {
  if (a.hr_zones && a.hr_zones.length > 0) {
    const s = [0, 0, 0, 0, 0]
    a.hr_zones.slice(0, 5).forEach((b, i) => { s[i] = b.time })
    return s
  }
  if (a.avg_hr && bounds && (a.moving_time_s ?? 0) > 0) {
    const s = [0, 0, 0, 0, 0]
    s[zoneOfHr(a.avg_hr, bounds)] = a.moving_time_s!
    return s
  }
  return null
}

// ---- 1) Yük ve form (Banister) ----

// Edwards TRIMP: bölge i'deki dakika × i.
export function trimp(secs: number[]): number {
  return secs.reduce((s, t, i) => s + (t / 60) * (i + 1), 0)
}

export type LoadDay = { d: string; load: number; atl: number; ctl: number; form: number }

export function loadSeries(acts: Activity[]): { days: LoadDay[]; skipped: number } {
  const bounds = zoneBounds(acts)
  const byDay = new Map<string, number>()
  let skipped = 0
  acts.forEach((a) => {
    const z = zoneSecs(a, bounds)
    if (!z) { skipped++; return }
    byDay.set(activityDate(a), (byDay.get(activityDate(a)) ?? 0) + trimp(z))
  })
  if (!byDay.size) return { days: [], skipped }
  const first = [...byDay.keys()].sort()[0]
  const today = todayStr()
  const ka = 1 - Math.exp(-1 / 7)
  const kc = 1 - Math.exp(-1 / 42)
  const days: LoadDay[] = []
  let atl = 0
  let ctl = 0
  for (let d = first; d <= today; d = addDays(d, 1)) {
    const load = byDay.get(d) ?? 0
    const form = ctl - atl // dünkü CTL − dünkü ATL
    atl += (load - atl) * ka
    ctl += (load - ctl) * kc
    days.push({ d, load, atl, ctl, form })
  }
  return { days, skipped }
}

// Form/CTL oranına göre durum; CTL çok düşükse null.
export function formLabel(form: number, ctlPrev: number): string | null {
  if (ctlPrev < 10) return null
  const r = form / ctlPrev
  if (r > 0.05) return 'Dinç'
  if (r >= -0.1) return 'Dengeli'
  if (r >= -0.3) return 'Yükleniyor (verimli aralık)'
  return 'Aşırı yük, toparlanmaya öncelik ver'
}

// ---- 2) Yoğunluk dağılımı ----

export type Intensity = { w: string; low: number; mid: number; high: number }

// Yalnızca gerçek bölge verisi olan aktiviteler; haftalık saniye (düşük Z1–Z2, orta Z3, yüksek Z4–Z5).
export function intensityWeekly(rows: Activity[]): Intensity[] {
  const m = new Map<string, Intensity>()
  rows.forEach((a) => {
    if (!a.hr_zones || !a.hr_zones.length) return
    const z = a.hr_zones.slice(0, 5).map((b) => b.time)
    while (z.length < 5) z.push(0)
    const w = weekStart(activityDate(a))
    const e = m.get(w) ?? { w, low: 0, mid: 0, high: 0 }
    e.low += z[0] + z[1]
    e.mid += z[2]
    e.high += z[3] + z[4]
    m.set(w, e)
  })
  return [...m.values()].sort((a, b) => a.w.localeCompare(b.w))
}

// ---- 3) DSÖ ----

export const STRENGTH_TYPES = ['WeightTraining', 'Crossfit']

export function whoWeek(acts: Activity[]): { minutes: number; strengthDays: number } {
  const bounds = zoneBounds(acts)
  const mon = weekStart(todayStr())
  let minutes = 0
  const days = new Set<string>()
  acts.forEach((a) => {
    if (activityDate(a) < mon) return
    if (STRENGTH_TYPES.includes(a.sport_type)) days.add(activityDate(a))
    const z = zoneSecs(a, bounds)
    if (z) minutes += (z[1] + z[2] + 2 * (z[3] + z[4])) / 60
  })
  return { minutes, strengthDays: days.size }
}

// ---- 4) Koşu tahmini (Riegel) ----

export const RUN_TYPES = ['Run', 'VirtualRun'] // TrailRun hariç
export const PRED_DISTS = [
  { key: '5K', label: '5K', m: 5000, minLongest: 0 },
  { key: '10K', label: '10K', m: 10000, minLongest: 0 },
  { key: 'HM', label: 'Yarı maraton', m: 21097.5, minLongest: 10000 },
  { key: 'M', label: 'Maraton', m: 42195, minLongest: 25000 },
]

export type Prediction = { label: string; s: number | null; prev: number | null }

function bestPredictions(runs: Activity[]) {
  const longest = Math.max(0, ...runs.map((a) => a.distance_m ?? 0))
  const out = new Map<string, number>()
  PRED_DISTS.forEach((p) => {
    if (longest < p.minLongest || !runs.length) return
    out.set(p.key, Math.min(...runs.map((a) => a.moving_time_s! * (p.m / a.distance_m!) ** 1.06)))
  })
  return out
}

export function runPredictions(acts: Activity[]): Prediction[] {
  const today = todayStr()
  const ok = acts.filter((a) => RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) >= 3000 && (a.moving_time_s ?? 0) > 0)
  const age = (a: Activity) => daysBetween(activityDate(a), today)
  const cur = bestPredictions(ok.filter((a) => age(a) < 42))
  const prev = bestPredictions(ok.filter((a) => age(a) >= 42 && age(a) < 84))
  return PRED_DISTS.map((p) => ({ label: p.label, s: cur.get(p.key) ?? null, prev: prev.get(p.key) ?? null }))
}

// saniye → h:mm:ss / mm:ss
export function fmtClock(s: number): string {
  const t = Math.round(s)
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const sec = t % 60
  const p = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${m}:${p(sec)}`
}

// ---- 5) En uzun koşu sınırı ----

export const ALL_RUN_TYPES = ['Run', 'VirtualRun', 'TrailRun']

export function runLimit(acts: Activity[]): { longestKm: number; limitKm: number; weekKm: number; avgKm: number; over: boolean } | null {
  const today = todayStr()
  const runs = acts.filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0)
  const recent = runs.filter((a) => daysBetween(activityDate(a), today) <= 30)
  if (!recent.length) return null
  const longestKm = Math.max(...recent.map((a) => a.distance_m!)) / 1000
  const mon = weekStart(today)
  const km = (from: string, to: string) =>
    runs.filter((a) => activityDate(a) >= from && activityDate(a) < to).reduce((s, a) => s + a.distance_m!, 0) / 1000
  const weekKm = km(mon, addDays(mon, 7))
  const avgKm = [1, 2, 3, 4].reduce((s, i) => s + km(addDays(mon, -7 * i), addDays(mon, -7 * (i - 1))), 0) / 4
  return { longestKm, limitKm: Math.round(longestKm * 1.1 * 10) / 10, weekKm, avgKm, over: avgKm > 0 && weekKm > avgKm * 1.3 }
}
