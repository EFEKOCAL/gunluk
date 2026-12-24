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

// Durum etiketinin altındaki küçük açıklama.
export const FORM_HINT: Record<string, string> = {
  'Dinç': 'son günlerde yük azaldı, vücut dinlenmiş; yarış ya da zorlu antrenman için uygun',
  'Dengeli': 'yükle toparlanma birbirini karşılıyor',
  'Yükleniyor (verimli aralık)': 'yük kondisyonun biraz üstünde; gelişmenin olduğu yer',
  'Aşırı yük, toparlanmaya öncelik ver': 'son haftanın yükü kondisyonunun çok üstünde; sakatlık ve yorgunluk riski',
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

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const h = s.length >> 1
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
}

// Son koşudan bu yana > 14 gün geçtiyse (paused) sınır, aradan önceki 8 haftanın ortanca koşusunun yarısıdır
// (amatör varsayımı, alt sınır). > 112 gün aradan sonra null.
export function runLimit(acts: Activity[]): { longestKm: number; limitKm: number; weekKm: number; avgKm: number; over: boolean; gapDays: number; paused: boolean } | null {
  const today = todayStr()
  const runs = acts.filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0)
  if (!runs.length) return null
  const lastDate = runs.map((a) => activityDate(a)).reduce((a, b) => (b > a ? b : a))
  const gapDays = daysBetween(lastDate, today)
  if (gapDays > 112) return null
  const paused = gapDays > 14
  const recent = runs.filter((a) => daysBetween(activityDate(a), today) <= 30)
  const longestKm = recent.length ? Math.max(...recent.map((a) => a.distance_m!)) / 1000 : 0
  const before = runs.filter((a) => {
    const d = daysBetween(activityDate(a), lastDate)
    return d >= 0 && d <= 55
  })
  const limitKm = paused
    ? Math.round(0.5 * median(before.map((a) => a.distance_m! / 1000)) * 10) / 10
    : Math.round(longestKm * 1.1 * 10) / 10
  const mon = weekStart(today)
  const km = (from: string, to: string) =>
    runs.filter((a) => activityDate(a) >= from && activityDate(a) < to).reduce((s, a) => s + a.distance_m!, 0) / 1000
  const weekKm = km(mon, addDays(mon, 7))
  const avgKm = [1, 2, 3, 4].reduce((s, i) => s + km(addDays(mon, -7 * i), addDays(mon, -7 * (i - 1))), 0) / 4
  return { longestKm, limitKm, weekKm, avgKm, over: avgKm > 0 && weekKm > avgKm * 1.3, gapDays, paused }
}

// Koşu yükü kartı: 30 günlük sınır geçerli bir referans mı? Son koşudan beri > 14 gün geçtiyse
// ya da son 28 günde 3'ten az koşu varsa değil (returning). runLimit'in sayısını değiştirmez.
export function runRecency(acts: Activity[]): { lastDate: string; gapDays: number; runs28: number; returning: boolean } | null {
  const today = todayStr()
  const dates = acts.filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0).map(activityDate)
  if (!dates.length) return null
  const lastDate = dates.reduce((a, b) => (b > a ? b : a))
  const gapDays = daysBetween(lastDate, today)
  const runs28 = dates.filter((d) => daysBetween(d, today) < 28).length
  return { lastDate, gapDays, runs28, returning: gapDays > 14 || runs28 < 3 }
}

// Not metni diz ağrısından söz ediyor mu ("diz ağrısı", "sol dizim ağrıyor", "dizde sızı").
export function isKneePain(text: string): boolean {
  const t = text.toLocaleLowerCase('tr-TR')
  return /(^|[^\p{L}])diz/u.test(t) && /ağr[ıi]|acı|sızı|sızl|sakat|incin/.test(t)
}

// ---- 6) Hedefe hazırlık ----

export type ReadinessMetrics = { weeklyKm: number; longestKm: number; weeklyVert: number; gapDays: number; paused: boolean }
export type GoalReadiness = { label: string; pct: number; weeks: number; limiter: string | null }

// Hedef koşular için kaba antrenör eşikleri (rahat bitirmek için)
export const GOALS = [
  { label: '10 km', km: 15, longest: 8, vert: 0 },
  { label: 'Yarı maraton (yol)', km: 30, longest: 16, vert: 0 },
  { label: 'Yarı maraton (trail)', km: 30, longest: 16, vert: 500 },
]

export function goalReadiness(acts: Activity[]): { m: ReadinessMetrics; goals: GoalReadiness[] } | null {
  const today = todayStr()
  const runs = acts.filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0)
  if (!runs.some((a) => daysBetween(activityDate(a), today) < 84)) return null
  const age = (a: Activity) => daysBetween(activityDate(a), today)
  const lastDate = runs.map((a) => activityDate(a)).reduce((a, b) => (b > a ? b : a))
  const gapDays = daysBetween(lastDate, today)
  const paused = gapDays > 14
  // Amatör varsayımı, alt sınır: haftalık km ve tırmanış = son 2 ve son 4 haftanın ortalamasından düşük olan
  const sum = (days: number, f: (a: Activity) => number) => runs.filter((a) => age(a) < days).reduce((s, a) => s + f(a), 0)
  const weeklyKm = Math.min(sum(14, (a) => a.distance_m!) / 1000 / 2, sum(28, (a) => a.distance_m!) / 1000 / 4)
  const weeklyVert = Math.min(sum(14, (a) => a.elevation_gain_m ?? 0) / 2, sum(28, (a) => a.elevation_gain_m ?? 0) / 4)
  // Son 6 hafta: en uzun tek koşu; 2 haftadan uzun arada sayılmaz
  const longestKm = paused ? 0 : Math.max(0, ...runs.filter((a) => age(a) < 42).map((a) => a.distance_m! / 1000))
  const m = { weeklyKm, longestKm, weeklyVert, gapDays, paused }

  const goals = GOALS.map((g) => {
    // Her bileşen: ad, mevcut, gereken, kaç haftada ulaşılır
    const comps: { name: string; pct: number; weeks: number }[] = []
    let w = weeklyKm, n = 0
    while (w < g.km) { w += Math.max(0.1 * w, 3); n++ }
    comps.push({ name: 'haftalık km', pct: Math.min(1, weeklyKm / g.km), weeks: n })
    let L = longestKm
    n = 0
    while (L < g.longest) { L += 1.5; n++ }
    comps.push({ name: 'en uzun koşu', pct: Math.min(1, longestKm / g.longest), weeks: n })
    if (g.vert > 0) {
      let v = weeklyVert
      n = 0
      while (v < g.vert) { v += Math.max(0.15 * v, 50); n++ }
      comps.push({ name: 'haftalık tırmanış', pct: Math.min(1, weeklyVert / g.vert), weeks: n })
    }
    // En zayıf halka belirler, ortalama değil
    const pct = Math.min(...comps.map((c) => c.pct))
    const worst = comps.reduce((a, b) => (b.weeks > a.weeks ? b : a))
    return { label: g.label, pct, weeks: worst.weeks, limiter: worst.weeks === 0 ? null : worst.name }
  })
  return { m, goals }
}

// ---- 7) Antrenman etiketleri ----

export type TrainingTag = { label: string; dots: number } // dots 0 = nokta gösterilmez

export const TAG_HINTS: [string, string][] = [
  ['Aerobik taban', 'zamanın çoğu rahat tempoda (Z1–Z2); kalp, damar ve kasların yakıt kullanımı, yıllar içinde birikir'],
  ['Eşik', 'zorlayan ama sürdürülebilir tempo (Z3); haftalar içinde gelişir'],
  ['VO2max', 'konuşamadığın yüksek tempo (Z4–Z5); oksijen kapasitesi, haftalar içinde gelişir ama hızlı kaybolur'],
  ['Süreklilik', 'uzun koşu (≥75 dk ya da ≥15 km); mesafeyi bitirebilme'],
  ['Kuvvet', 'ağırlık çalışması ya da dik yokuş (km başına ≥25 m tırmanış); kas ve tendon gücü'],
  ['Esneklik', 'yoga ya da pilates; hareket açıklığı'],
]

// Sürenin payına göre nokta: %60+ → 3, %30+ → 2, %10+ → 1
function dotsOf(frac: number): number {
  return frac >= 0.6 ? 3 : frac >= 0.3 ? 2 : frac >= 0.1 ? 1 : 0
}

// Aktivitenin çalıştırdığı nitelikler; estimated = bölge ortalama nabızdan tahmin edildi.
export function trainingTags(a: Activity, bounds: Zones | null): { tags: TrainingTag[]; estimated: boolean } {
  const tags: TrainingTag[] = []
  let estimated = false
  const t = a.sport_type
  const flexible = t === 'Yoga' || t === 'Pilates'
  if (!STRENGTH_TYPES.includes(t) && !flexible) {
    const z = zoneSecs(a, bounds)
    const total = z ? z.reduce((s, x) => s + x, 0) : 0
    if (z && total > 0) {
      estimated = !a.hr_zones || a.hr_zones.length === 0
      const low = z[0] + z[1]
      const mid = z[2]
      const high = z[3] + z[4]
      const dl = dotsOf(low / total)
      const dm = dotsOf(mid / total)
      const dh = dotsOf(high / total)
      if (t !== 'EBikeRide' && low >= 600 && dl > 0) tags.push({ label: 'Aerobik taban', dots: dl })
      if (mid >= 300 && dm > 0) tags.push({ label: 'Eşik', dots: dm })
      if (high >= 300 && dh > 0) tags.push({ label: 'VO2max', dots: dh })
    }
  }
  const dist = a.distance_m ?? 0
  const isRun = ALL_RUN_TYPES.includes(t)
  if (isRun && ((a.moving_time_s ?? 0) >= 4500 || dist >= 15000)) tags.push({ label: 'Süreklilik', dots: 0 })
  if (STRENGTH_TYPES.includes(t) || ((isRun || t === 'Hike') && dist >= 2000 && (a.elevation_gain_m ?? 0) / (dist / 1000) >= 25)) {
    tags.push({ label: 'Kuvvet', dots: 0 })
  }
  if (flexible) tags.push({ label: 'Esneklik', dots: 0 })
  return { tags, estimated }
}

// ---- 8) Dönüş planı ----

export type ReturnPlan = {
  steps: { date: string; km: number }[] // sıradaki koşu ve devamı (en fazla 5)
  left: number // hedefe kalan koşu sayısı (steps dahil)
  targetKm: number
  baseKnown: boolean // hedef ortancadan mı geldi (yoksa varsayılan 5 km)
  started: boolean // dönüş koşularına başlandı mı
  walkRun: boolean // ilk koşu yürüyüş-koşu mu
  held: boolean // ağrı notu yeni kapandı: artış yok
  gapDays: number
  runs28: number
}

// Aradan önceki 8 haftanın (son koşudan geriye) ortanca mesafesinden hedef ve ilk koşu. Yüzdeler temkinli varsayımdır.
function returnStart(before: Activity[], gapDays: number): { targetKm: number; firstKm: number; baseKnown: boolean; walkRun: boolean } {
  const last = before.length ? activityDate(before[before.length - 1]) : ''
  const base = before.filter((a) => daysBetween(activityDate(a), last) <= 55).map((a) => a.distance_m! / 1000)
  const baseKnown = base.length >= 3
  const targetKm = baseKnown ? Math.max(1, floor1(median(base))) : 5
  const walkRun = !baseKnown || gapDays > 56
  const pct = gapDays > 28 ? 0.35 : gapDays > 14 ? 0.5 : 0.7
  const firstKm = walkRun ? Math.min(3, targetKm) : Math.max(1, floor1(Math.min(6, targetKm * pct)))
  return { targetKm, firstKm, baseKnown, walkRun }
}

// Aşağı yuvarlanır ki %10 aşılmasın.
const floor1 = (x: number) => Math.floor(x * 10 + 1e-6) / 10
const growKm = (longest: number, target: number) => Math.min(target, Math.max(1, floor1(longest * 1.1)))

// Plan saklanmaz, her seferinde koşu geçmişinden yeniden kurulur. Dönüş döneminde (runRecency ile aynı kural) yapılan
// ilk koşuyla başlar; > 14 gün arada baştan kurulur; hedef mesafeye (%5 payla) ulaşınca biter.
// painClearedOn: diz ağrısı notunun en son kapatıldığı gün; o günden sonra koşu yoksa mesafe artmaz.
export function returnPlan(acts: Activity[], freq: number, painClearedOn: string | null = null): ReturnPlan | null {
  const today = todayStr()
  const runs = acts
    .filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0)
    .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local))
  const rec = runRecency(runs)
  if (!rec) return null

  let plan: (ReturnType<typeof returnStart> & { longest: number }) | null = null
  runs.forEach((a, i) => {
    const d = activityDate(a)
    const gap = i ? daysBetween(activityDate(runs[i - 1]), d) : Infinity
    let prior = 0
    for (let j = i - 1; j >= 0 && daysBetween(activityDate(runs[j]), d) < 28; j--) prior++
    if (gap > 14 || (!plan && prior < 3)) plan = { ...returnStart(runs.slice(0, i), gap), longest: 0 }
    if (!plan) return
    plan.longest = Math.max(plan.longest, a.distance_m! / 1000)
    if (plan.longest >= plan.targetKm * 0.95) plan = null
  })
  const active = (rec.gapDays > 14 ? null : plan) as (ReturnType<typeof returnStart> & { longest: number }) | null
  if (!active && !rec.returning) return null

  const start = active ?? returnStart(runs, rec.gapDays)
  const held = !!active && painClearedOn != null && painClearedOn >= rec.lastDate
  let km = active ? (held ? Math.min(start.targetKm, Math.max(1, floor1(active.longest))) : growKm(active.longest, start.targetKm)) : start.firstKm

  // Tarihler: araya en az 1 boş gün, haftada en fazla 3 koşu.
  const f = Math.min(3, Math.max(1, Math.round(freq)))
  const perWeek = new Map<string, number>()
  runs.forEach((a) => { const w = weekStart(activityDate(a)); perWeek.set(w, (perWeek.get(w) ?? 0) + 1) })
  const fit = (d: string) => ((perWeek.get(weekStart(d)) ?? 0) >= f ? addDays(weekStart(d), 7) : d)
  const earliest = addDays(rec.lastDate, 2)
  let date = fit(earliest > today ? earliest : today)
  const steps: ReturnPlan['steps'] = []
  let left = 0
  for (;;) {
    left++
    if (steps.length < 5) steps.push({ date, km })
    if (km >= start.targetKm * 0.95) break
    perWeek.set(weekStart(date), (perWeek.get(weekStart(date)) ?? 0) + 1)
    date = fit(addDays(date, { 1: 7, 2: 3, 3: 2 }[f]!))
    km = growKm(km, start.targetKm)
  }
  return { steps, left, targetKm: start.targetKm, baseKnown: start.baseKnown, started: !!active, walkRun: !active && start.walkRun, held, gapDays: rec.gapDays, runs28: rec.runs28 }
}

// ---- 9) Sıradaki antrenman ----

export type NextWorkout = { title: string; detail: string; why: string }
export const FREQ_NOTE: Record<number, string> = {
  1: 'Haftada 1 koşu kaybı yavaşlatır ama kondisyonu tam korumaz; o tek koşuda yoğunluğu korumak önemli.',
  2: 'Haftada 2 koşu, yoğunluk korunursa kondisyonu korur (Spiering ve ark. 2021); hafif gelişim de mümkün.',
  3: 'Haftada 3 koşu, gelişim için önerilen en alt sıklık (ACSM: haftada 3–5 gün).',
  4: 'Haftada 4 koşu gelişim sağlar; tendon ve dizler için artışı yavaş tut.',
}

const fmt1 = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: 1 })

// Son 28 gündeki koşu sayısı / 4, 1..4 arası
export function defaultFreq(acts: Activity[]): number {
  const today = todayStr()
  const n = acts.filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0 && daysBetween(activityDate(a), today) < 28).length
  return Math.min(4, Math.max(1, Math.round(n / 4)))
}

// Bölge aralığı metni: "Z2, 130–150 nabız"; sınır yoksa sadece "Z2". Başlangıç ve bitiş bölge indeksi (0 tabanlı).
function zoneRange(bounds: Zones | null, from: number, to = from): string {
  const label = from === to ? `Z${from + 1}` : `Z${from + 1}–Z${to + 1}`
  if (!bounds) return label
  const max = bounds[to].max
  return `${label}, ${bounds[from].min}${max < 0 ? '+' : `–${max}`} nabız`
}

// Dönüş döneminde kullanılmaz: kart önce returnPlan'a bakar.
export function nextWorkout(acts: Activity[], freq: number, run: 'normal' | 'easy' | 'easyOrRest' = 'normal'): NextWorkout | null {
  const today = todayStr()
  const runs = acts.filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0)
  if (!runs.length) return null
  const lim = runLimit(acts)
  const limitKm = lim?.limitKm ?? 5
  const bounds = zoneBounds(acts)
  const easyZ = zoneRange(bounds, 0, 1)
  const thrZ = zoneRange(bounds, 2)
  const highZ = zoneRange(bounds, 3)
  const quality = (a: Activity) => {
    const t = trainingTags(a, bounds).tags
    return t.some((x) => x.label === 'Eşik' || x.label === 'VO2max')
  }
  const last28 = runs.filter((a) => daysBetween(activityDate(a), today) < 28)
  const easyKm = Math.round(Math.min(last28.length ? median(last28.map((a) => a.distance_m! / 1000)) : limitKm, limitKm) * 2) / 2
  const longKm = limitKm
  const easy = (): NextWorkout => ({ title: 'Kolay koşu', detail: `Kolay tempo (${easyZ}), ~${fmt1(easyKm)} km.`, why: '' })

  const sorted = [...runs].sort((a, b) => (activityDate(a) < activityDate(b) ? -1 : activityDate(a) > activityDate(b) ? 1 : 0))
  for (let i = sorted.length - 1; i > 0; i--) {
    if (daysBetween(activityDate(sorted[i - 1]), activityDate(sorted[i])) > 14) {
      if (daysBetween(activityDate(sorted[i]), today) <= 14) {
        return { ...easy(), why: 'Aradan sonraki ilk 2 hafta: sadece kolay koşu. Önce tendon ve eklemler, sonra yoğunluk.' }
      }
      break
    }
  }

  if (lim?.over) {
    return { title: 'Dinlenme ya da kısa kolay koşu', detail: `Koşacaksan kolay tempo (${easyZ}), en fazla ${fmt1(easyKm / 2)} km.`, why: 'Bu hafta son 4 haftanın ortalamasından %30\'dan fazla koştun (Nielsen 2014).' }
  }

  const latest = sorted[sorted.length - 1]
  if (daysBetween(activityDate(latest), today) < 2 && quality(latest)) {
    return { ...easy(), title: 'Kolay koşu ya da dinlenme', why: 'Son 48 saatte sert antrenman yaptın; sert günün ardından kolay gün gelir.' }
  }

  const f = Math.min(4, Math.max(1, Math.round(freq)))
  const slots = ({ 1: ['karma'], 2: ['esik', 'uzun'], 3: ['esik', 'uzun', 'kolay'], 4: ['kalite', 'uzun', 'kolay', 'kolay'] } as Record<number, string[]>)[f]
  const mon = weekStart(today)
  const thisWeek = runs.filter((a) => activityDate(a) >= mon)
  if (thisWeek.length >= f) {
    return { title: 'Bu haftanın koşuları tamam', detail: 'Dinlenme, kuvvet ya da esneklik çalışması.', why: `Haftada ${f} koşu hedefine ulaştın.` }
  }
  if (run === 'easy') {
    return { ...easy(), why: 'Kas yorgunluğu orta: sert antrenman bugüne konmaz.' }
  }
  if (run === 'easyOrRest') {
    return { ...easy(), title: 'Kolay koşu ya da dinlenme', why: 'Kas yorgunluğu ağır: bugün zorlamadan.' }
  }
  const isQ = (s: string) => s === 'esik' || s === 'kalite' || s === 'karma'
  const take = (...order: ((s: string) => boolean)[]) => {
    for (const m of order) {
      const i = slots.findIndex(m)
      if (i >= 0) { slots.splice(i, 1); return }
    }
  }
  const longMin = Math.max(8, 0.8 * (lim?.longestKm ?? 0))
  for (const a of thisWeek) {
    if (quality(a)) take(isQ)
    else if (trainingTags(a, bounds).tags.some((x) => x.label === 'Süreklilik') || a.distance_m! / 1000 >= longMin) take((s) => s === 'uzun', (s) => s === 'kolay')
    else take((s) => s === 'kolay', (s) => s === 'uzun', (s) => s === 'karma')
  }
  const slot = slots.find(isQ) ?? slots.find((s) => s === 'uzun') ?? slots.find((s) => s === 'kolay')
  if (slot === 'kalite' || slot === 'esik') {
    const lastQ = [...sorted].reverse().find((a) => daysBetween(activityDate(a), today) <= 14 && quality(a))
    const lastTags = lastQ ? trainingTags(lastQ, bounds).tags.map((x) => x.label) : []
    if (slot === 'kalite' && lastTags.includes('Eşik') && !lastTags.includes('VO2max')) {
      return { title: 'VO2max antrenmanı', detail: `15 dk kolay ısınma, 5×3 dk yüksek tempo (${highZ}), aralarda 2 dk yavaş koşu, 10 dk soğuma.`, why: 'Haftanın kalite antrenmanı; eşik ile dönüşümlü.' }
    }
    return { title: 'Eşik antrenmanı', detail: `15 dk kolay ısınma, 3×8 dk eşik tempo (${thrZ}), aralarda 2 dk yavaş koşu, 10 dk soğuma.`, why: 'Haftanın kalite antrenmanı: zorlayan ama sürdürülebilir tempo.' }
  }
  if (slot === 'karma') {
    return { title: 'Kolay koşu + kısa eşik', detail: `Kolay tempo (${easyZ}) içinde 2×8 dk eşik (${thrZ}), toplam ~${fmt1(easyKm)} km.`, why: 'Haftada tek koşuda kondisyonu korumanın anahtarı yoğunluğu korumak (Spiering ve ark. 2021).' }
  }
  if (slot === 'uzun') {
    return { title: 'Uzun koşu', detail: `Kolay tempo (${easyZ}), en fazla ${fmt1(longKm)} km.`, why: 'Haftanın uzun koşusu: süreklilik için. Sınır, son 30 günün en uzun koşusunun %10 fazlası.' }
  }
  return { ...easy(), why: 'Haftalık koşuların çoğu kolay olmalı (~%80; Seiler 2010).' }
}
