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

// Son 7 ya da 42 günde sürenin dörtte birinden fazlası nabızsızsa yükün yönü söylenemez (sınır varsayım).
export function nabizEksik(acts: Activity[]): boolean {
  const today = todayStr()
  const pay = (gun: number) => {
    const l = acts.filter((a) => { const d = daysBetween(activityDate(a), today); return d >= 0 && d < gun })
    const top = (x: Activity[]) => x.reduce((s, a) => s + (a.moving_time_s ?? 0), 0)
    return top(l) > 0 ? top(l.filter((a) => !a.avg_hr && !a.hr_zones?.length)) / top(l) : 0
  }
  return pay(7) > 0.25 || pay(42) > 0.25
}

// Form/CTL oranına göre durum; CTL çok düşükse null.
export function formLabel(form: number, ctlPrev: number): string | null {
  if (ctlPrev < 10) return null
  const r = form / ctlPrev
  if (r > 0.05) return 'Yük azalıyor'
  if (r >= -0.1) return 'Yük dengede'
  if (r >= -0.3) return 'Yük artıyor'
  return 'Yük çok arttı'
}

// Durum etiketinin altındaki küçük açıklama. Bu yük bütün sporların nabzından gelir; koşuya hazır olmayı göstermez.
export const FORM_HINT: Record<string, string> = {
  'Yük azalıyor': 'son günlerde alıştığından az çalıştın, vücut dinleniyor',
  'Yük dengede': 'son günlerin yükü alıştığın kadar',
  'Yük artıyor': 'son günlerde alıştığından biraz çok çalıştın',
  'Yük çok arttı': 'son haftanın yükü alıştığının çok üstünde; toparlanmaya öncelik ver',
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

export type Prediction = { label: string; s: number | null }

function bestPredictions(runs: Activity[]) {
  const longest = Math.max(0, ...runs.map((a) => a.distance_m ?? 0))
  const out = new Map<string, number>()
  PRED_DISTS.forEach((p) => {
    if (longest < p.minLongest || !runs.length) return
    out.set(p.key, Math.min(...runs.map((a) => a.moving_time_s! * (p.m / a.distance_m!) ** 1.06)))
  })
  return out
}

// Son 6 haftada tempolu (Z3 ve üstü) koşu yoksa tahmin yok: yalnızca kolay koşulardan çıkan süre kondisyonu olduğundan kötü gösterir.
export function runPredictions(acts: Activity[]): Prediction[] {
  const today = todayStr()
  const bounds = zoneBounds(acts)
  const son = acts.filter((a) => RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) >= 3000 && (a.moving_time_s ?? 0) > 0 && daysBetween(activityDate(a), today) < 42)
  if (!son.some((a) => trainingTags(a, bounds).tags.some((x) => x.label === 'Eşik' || x.label === 'VO2max'))) return []
  const cur = bestPredictions(son)
  return PRED_DISTS.map((p) => ({ label: p.label, s: cur.get(p.key) ?? null }))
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
export function runLimit(acts: Activity[]): { longestKm: number; limitKm: number; weekKm: number; avgKm: number; gapDays: number; paused: boolean } | null {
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
  return { longestKm, limitKm, weekKm, avgKm, gapDays, paused }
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
  // Son 6 hafta: en uzun tek koşu; 2 haftadan uzun aradan önceki koşular sayılmaz
  const ages = runs.map(age).sort((x, y) => x - y)
  const cut = ages.findIndex((x, i) => i > 0 && x - ages[i - 1] > 14)
  const from = cut < 0 ? Infinity : ages[cut - 1]
  const longestKm = paused ? 0 : Math.max(0, ...runs.filter((a) => age(a) < 42 && age(a) <= from).map((a) => a.distance_m! / 1000))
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

// ---- 8) Uzun koşu hakkı ve dönüş planı ----

// Tek koşu tavanı, düzenli koşulan hafta sayısına göre (0, 1, 2 … hafta); sonra haftada 1,5 km açılır, 12. haftada kalkar. Kanıtlanmış eşik değil, varsayım.
const EARNED_KM = [6, 7, 8, 10, 12, 15]
const earnedKm = (weeks: number) => EARNED_KM[weeks] ?? (weeks < 12 ? 15 + 1.5 * (weeks - 5) : Infinity)

// daysBetween ile aynı sonuç; trend aynı tarihleri binlerce kez karşılaştırdığı için gün numarası saklanır.
const dayNos = new Map<string, number>()
function dayNo(s: string): number {
  let n = dayNos.get(s)
  if (n == null) {
    const [y, m, d] = s.split('-').map(Number)
    dayNos.set(s, (n = Date.UTC(y, m - 1, d) / 86400000))
  }
  return n
}
const dayGap = (a: string, b: string) => dayNo(b) - dayNo(a)

// d gününden geriye 7'şer günlük pencerelerde kaç hafta düzenli koşulmuş (haftada en az 2 koşu; sıklık 1 ise 1).
// Arada bir eksik hafta affedilir ama sayılmaz; 14 günden uzun ara sayacı sıfırlar.
function regularWeeks(dates: string[], d: string, freq: number): number {
  const since = addDays(d, -100) // tavan 12 haftada kalkar, daha eskisi gerekmez
  const ago = dates.filter((x) => x >= since && x < d).map((x) => dayGap(x, d)).sort((a, b) => a - b)
  const cut = ago.findIndex((x, i) => x - (i ? ago[i - 1] : 0) > 14)
  const chain = cut < 0 ? ago : ago.slice(0, cut)
  const need = Math.min(2, Math.max(1, Math.round(freq)))
  let n = 0
  let missed = 0
  const oldest = chain[chain.length - 1] ?? 0
  for (let k = 0; 7 * k < oldest; k++) {
    const w = chain.filter((x) => x > 7 * k && x <= 7 * k + 7)
    if (w.length >= need) n++
    else if (++missed > 1) break
  }
  return Math.min(n, Math.floor(oldest / 7))
}

// Alışılmış mesafe: kilodaki ana kilo gibi, tek tek koşulara değil düzene bakan trend.
// - Önerilen sınırda kalan koşu trendi o mesafeye taşır; kısa kolay koşu düşürmez.
// - Sınırı %10'dan fazla aşan koşu (ego) yalnızca farkın onda biri kadar sayılır (fark en çok trendin yarısı, 4 günde bir).
//   O mesafe son 4 haftada en az 6 kez (haftada 1 koşuda 4 kez) ağrısız koşulduysa artık ego sayılmaz; trend ona
//   bir anda değil, her koşuda normal artış adımıyla yaklaşır. Diz ağrısı notu kapanmadan önceki koşular kanıt sayılmaz.
// - 10 gün boyunca trendin %80'ine varan koşu yoksa trend her gün %2 düşer; 14 günden uzun ara baştan başlatır.
// Katsayılar varsayımdır. ego: son koşu sınırı aştıysa o koşunun mesafesi.
function habitTrend(sorted: Activity[], ref: string, freq: number, painClearedOn: string | null): { habitKm: number; ego: number | null } {
  const dates = sorted.map(activityDate)
  let i0 = 0
  dates.forEach((d, i) => { if (i && dayGap(dates[i - 1], d) > 14) i0 = i })
  let habit = START_KM - 0.5
  let fresh = true
  const from = dates.findIndex((d) => dayGap(d, ref) <= 120)
  if (from > i0) {
    // Aradan beri uzun süredir koşuyor: pencerenin ilk 4 haftasında en az iki kez koşulan mesafeden başla.
    const kms = sorted.slice(from).filter((a) => dayGap(activityDate(a), ref) > 92).map((a) => a.distance_m! / 1000).sort((a, b) => b - a)
    if (kms.length > 1) { habit = kms[1]; fresh = false }
    i0 = from
  }
  let anchor = dates[i0] ?? ref // trendi ayakta tutan son koşu
  const decay = (d: string) => {
    const days = dayGap(anchor, d) - 10
    if (days <= 0) return
    habit *= 0.98 ** days
    anchor = addDays(d, -10)
  }
  let ego: number | null = null
  let credited = '' // üst üste ego koşuları trendi taşımasın: 4 günde bir sayılır
  for (let i = i0; i < sorted.length; i++) {
    const km = sorted[i].distance_m! / 1000
    const d = dates[i]
    decay(d)
    const allowed = Math.min(growKm(habit, Infinity), earnedKm(regularWeeks(dates, d, freq)))
    const month = addDays(d, -28)
    const proven = km > allowed * 1.1 && sorted.filter((a, j) => j < i && dates[j] >= month && (!painClearedOn || painClearedOn > d || dates[j] > painClearedOn) && a.distance_m! / 1000 >= km * 0.9).length >= (freq <= 1 ? 4 : 6)
    ego = null
    if (km > allowed * 1.1 && !proven) {
      ego = km
      if (!credited || dayGap(credited, d) >= 4) { habit += 0.1 * Math.min(km - habit, habit * 0.5); credited = d }
    }
    else if (km > habit) habit = Math.max(habit, Math.min(km, allowed))
    else if (fresh) habit = Math.max(START_KM - 1.5, km)
    fresh = false
    if (km >= habit * 0.8) anchor = d
  }
  if (dates.length && dayGap(dates[dates.length - 1], ref) > 14) return { habitKm: START_KM - 0.5, ego: null }
  decay(ref)
  return { habitKm: habit, ego }
}

// Kartta gösterilen koşu trendi ve uzun koşu tavanı (capKm null = tavan kalktı).
export function runTrend(acts: Activity[], freq: number, painClearedOn: string | null = null): { habitKm: number; ego: number | null; weeks: number; capKm: number | null; need: number } | null {
  const today = todayStr()
  const runs = sortedRuns(acts)
  if (!runs.length || daysBetween(activityDate(runs[runs.length - 1]), today) > 14) return null
  const weeks = regularWeeks(runs.map(activityDate), today, freq)
  const cap = earnedKm(weeks)
  return { ...habitTrend(runs, today, freq, painClearedOn), weeks, capKm: cap === Infinity ? null : cap, need: Math.min(2, freq) }
}

export type TrendDay = { d: string; km: number | null; habit: number | null }

// Grafik: son 90 günün her günü için o günkü koşu (günün en uzunu) ve alışılmış mesafe; 14 günden uzun arada çizgi kesilir.
export function runTrendSeries(acts: Activity[], freq: number, painClearedOn: string | null = null): TrendDay[] {
  const today = todayStr()
  const runs = sortedRuns(acts)
  const first = runs.find((a) => daysBetween(activityDate(a), today) < 90)
  if (!first) return []
  const out: TrendDay[] = []
  let n = 0
  for (let d = activityDate(first); d <= today; d = addDays(d, 1)) {
    let km: number | null = null
    while (n < runs.length && activityDate(runs[n]) <= d) {
      if (activityDate(runs[n]) === d) km = Math.max(km ?? 0, runs[n].distance_m! / 1000)
      n++
    }
    const paused = daysBetween(activityDate(runs[n - 1]), d) > 14
    out.push({ d, km, habit: paused ? null : habitTrend(runs.slice(Math.max(0, n - 200), n), d, freq, painClearedOn).habitKm })
  }
  return out
}

const sortedRuns = (acts: Activity[]) => acts
  .filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0)
  .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local))

// Mesafe aralığının yaklaşık süresi: son 10 koşunun ortanca temposuyla.
export function runMinutes(acts: Activity[], from: number, to: number): string | null {
  const paces = acts
    .filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) >= 1000 && (a.moving_time_s ?? 0) > 0)
    .sort((a, b) => b.start_date_local.localeCompare(a.start_date_local))
    .slice(0, 10)
    .map((a) => a.moving_time_s! / 60 / (a.distance_m! / 1000))
  if (!paces.length) return null
  const p = median(paces)
  return `yaklaşık ${Math.round(from * p)}–${Math.round(to * p)} dk`
}

export type ReturnPlan = {
  steps: { date: string; fromKm: number; km: number }[] // sıradaki koşu ve devamı (en fazla 5); fromKm–km aralığı
  left: number // hedefe kalan koşu sayısı (steps dahil)
  targetKm: number
  baseKnown: boolean // hedef ortancadan mı geldi (yoksa varsayılan 6 km)
  started: boolean // dönüş koşularına başlandı mı
  walkRun: boolean // uzun ara ya da az geçmiş: ilk koşuda yürüyüş araları önerilir
  ego: number | null // son koşu önerinin çok üstündeyse mesafesi: sıradaki koşu kısalır, bir gün fazla dinlenilir
  held: boolean // ağrı notu yeni kapandı: artış yok
  gapDays: number
  runs28: number
  sert: boolean // koşu dışı sert gün ya da bugün bacak: ilk tarih en erken yarın
  bacak: ReturnType<typeof bacakGunu>
}

// Dönüş 4–5 km ile başlar, her koşuda yaklaşık yarım km artar (kullanıcı tercihi; kanıtlanmış eşik değildir).
const START_KM = 5
const MIN_TARGET_KM = 6
const MIN_PLAN_RUNS = 3

// Hedef: aradan önceki 8 haftanın (son koşudan geriye) ortanca mesafesi, en az 6 km.
function returnStart(before: Activity[], gapDays: number): { targetKm: number; baseKnown: boolean; walkRun: boolean } {
  const last = before.length ? activityDate(before[before.length - 1]) : ''
  const base = before.filter((a) => daysBetween(activityDate(a), last) <= 55).map((a) => a.distance_m! / 1000)
  const baseKnown = base.length >= 3
  const targetKm = Math.max(MIN_TARGET_KM, baseKnown ? floor1(median(base)) : 0)
  return { targetKm, baseKnown, walkRun: !baseKnown || gapDays > 56 }
}

const floor1 = (x: number) => Math.floor(x * 10 + 1e-6) / 10
// Bir sonraki koşunun üst ucu: alışılmış mesafeden 0,5 km ya da %10 fazla (büyük olan).
const growKm = (longest: number, target: number) => Math.min(target, Math.max(START_KM - 1, floor1(longest + Math.max(0.5, longest * 0.1))))
// Önerilen aralığın alt ucu
const fromKm = (km: number) => Math.max(1, floor1(km - 1))

// Plan saklanmaz, her seferinde koşu geçmişinden yeniden kurulur. Dönüş döneminde (runRecency ile aynı kural) yapılan
// ilk koşuyla başlar; > 14 gün arada baştan kurulur; en az 3 koşudan sonra hedef mesafeye (%5 payla) ulaşınca biter.
// painClearedOn: diz ağrısı notunun en son kapatıldığı gün; o günden sonra koşu yoksa mesafe artmaz.
export function returnPlan(acts: Activity[], freq: number, painClearedOn: string | null = null): ReturnPlan | null {
  const today = todayStr()
  const runs = sortedRuns(acts)
  const rec = runRecency(runs)
  if (!rec) return null

  let plan: (ReturnType<typeof returnStart> & { n: number }) | null = null
  runs.forEach((a, i) => {
    const d = activityDate(a)
    const gap = i ? daysBetween(activityDate(runs[i - 1]), d) : Infinity
    let prior = 0
    for (let j = i - 1; j >= 0 && daysBetween(activityDate(runs[j]), d) < 28; j--) prior++
    if (gap > 14 || (!plan && prior < 3)) plan = { ...returnStart(runs.slice(0, i), gap), n: 0 }
    if (!plan) return
    plan.n++
    if (plan.n >= MIN_PLAN_RUNS && habitTrend(runs.slice(0, i + 1), d, freq, painClearedOn).habitKm >= plan.targetKm * 0.95) plan = null
  })
  const active = (rec.gapDays > 14 ? null : plan) as (ReturnType<typeof returnStart> & { n: number }) | null
  if (!active && !rec.returning) return null

  const start = active ?? returnStart(runs, rec.gapDays)
  const held = !!active && painClearedOn != null && painClearedOn >= rec.lastDate

  // Tarihler: araya en az 1 boş gün, haftada en fazla 3 koşu.
  const f = Math.min(3, Math.max(1, Math.round(freq)))
  const perWeek = new Map<string, number>()
  runs.forEach((a) => { const w = weekStart(activityDate(a)); perWeek.set(w, (perWeek.get(w) ?? 0) + 1) })
  const fit = (d: string) => ((perWeek.get(weekStart(d)) ?? 0) >= f ? addDays(weekStart(d), 7) : d)
  const { habitKm, ego } = habitTrend(runs, today, freq, painClearedOn)
  const earliest = addDays(rec.lastDate, ego ? 3 : 2)
  const bacak = bacakGunu(acts)
  const sert = sertGun(acts) || bacak?.gun === 'bugun'
  const enErken = sert ? addDays(today, 1) : today
  let date = fit(earliest > enErken ? earliest : enErken)
  const dates = runs.map(activityDate) // planlanan koşular da eklenir: tavan ilerleyen haftalarda açılır
  const cap = (km: number) => Math.min(km, earnedKm(regularWeeks(dates, date, freq)))
  let habit = habitKm
  let km = cap(active ? (held ? Math.min(start.targetKm, Math.max(1, floor1(habit))) : growKm(habit, start.targetKm)) : START_KM)
  if (ego) km = floor1(km * 0.8)
  const steps: ReturnPlan['steps'] = []
  let left = 0
  for (;;) {
    left++
    if (steps.length < 5) steps.push({ date, fromKm: fromKm(km), km })
    if (km >= start.targetKm * 0.95 && (active?.n ?? 0) + left >= MIN_PLAN_RUNS) break
    perWeek.set(weekStart(date), (perWeek.get(weekStart(date)) ?? 0) + 1)
    dates.push(date)
    date = fit(addDays(date, { 1: 7, 2: 3, 3: 2 }[f]!))
    habit = Math.max(habit, km)
    km = cap(growKm(habit, start.targetKm))
  }
  return { steps, left, targetKm: start.targetKm, baseKnown: start.baseKnown, started: !!active, walkRun: !active && start.walkRun, ego, held, gapDays: rec.gapDays, runs28: rec.runs28, sert, bacak }
}

// ---- 9) Sıradaki antrenman ----

// Koşu dışı sert gün: dün ya da bugün toplam en az 10 dk 4.–5. bölge (bisiklet, kayak...).
export function sertGun(acts: Activity[]): boolean {
  const today = todayStr()
  const sn = acts.filter((a) => { const d = daysBetween(activityDate(a), today); return d >= 0 && d < 2 && !ALL_RUN_TYPES.includes(a.sport_type) })
    .reduce((s, a) => s + (a.hr_zones ?? []).slice(3, 5).reduce((x, z) => x + z.time, 0), 0)
  return sn >= 600
}

// Gym defterinde ana hareket olarak bacak: bugün mü, dün mü; zor = tükenişe yakın (RPE 9+). Ağır bacak seansından sonra koşu 24 saat,
// bazı ölçülerde 48 saat etkileniyor (Doma 2015, 2019); tükenişe giden setler toparlanmayı 48 saate uzatıyor (Pareja-Blanco 2020).
export function bacakGunu(acts: Activity[]): { gun: 'bugun' | 'dun'; zor: boolean } | null {
  const today = todayStr()
  let en: { gun: 'bugun' | 'dun'; zor: boolean } | null = null
  for (const a of acts) {
    const d = a.gym ? daysBetween(activityDate(a), today) : 9
    if (d < 0 || d > 1) continue
    const y = ['onbacak', 'kalca', 'arkabacak', 'baldir'].map((b) => a.gym![b]).filter((x) => x?.w === 1)
    if (y.length && (!en || d === 0)) en = { gun: d ? 'dun' : 'bugun', zor: y.some((x) => x!.zor) }
  }
  return en
}
export const RAHAT_TRAINER = 'Hareket etmek istersen 20–30 dk çok rahat trainer (Z1) ya da yürüyüş.'

export type NextWorkout = { title: string; detail: string; why: string; tur?: 'dinlen' | 'kademeli' } // tur yoksa haftalık plandan
export const FREQ_NOTE: Record<number, string> = {
  1: 'Haftada 1 koşu kaybı yavaşlatır ama kondisyonu tam korumaz; o tek koşuda yoğunluğu korumak önemli.',
  2: 'Haftada 2 koşu, yoğunluk korunursa kondisyonu korur (Spiering ve ark. 2021); hafif gelişim de mümkün.',
  3: 'Haftada 3 koşu, gelişim için önerilen en alt sıklık (ACSM: haftada 3–5 gün).',
  4: 'Haftada 4 koşu gelişim sağlar; tendon ve dizler için artışı yavaş tut.',
}

const fmt1 = (x: number) => x.toLocaleString('tr-TR', { maximumFractionDigits: 1 })
export const fmtKmRange = (from: number, to: number) => `${fmt1(from)}–${fmt1(to)} km`

// Seçim yapılmadıysa 3 (gelişim için önerilen en alt sıklık); zaten daha sık koşuluyorsa 4
export function defaultFreq(acts: Activity[]): number {
  const today = todayStr()
  const n = acts.filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0 && daysBetween(activityDate(a), today) < 28).length
  return Math.min(4, Math.max(3, Math.floor(n / 4)))
}

// Bölge aralığı metni: "Z2, 130–150 nabız"; sınır yoksa sadece "Z2". Başlangıç ve bitiş bölge indeksi (0 tabanlı).
function zoneRange(bounds: Zones | null, from: number, to = from): string {
  const label = from === to ? `Z${from + 1}` : `Z${from + 1}–Z${to + 1}`
  if (!bounds) return label
  const max = bounds[to].max
  return `${label}, ${bounds[from].min}${max < 0 ? '+' : `–${max}`} nabız`
}

// Dönüş döneminde kullanılmaz: kart önce returnPlan'a bakar.
// Sert gün ve yorgunluk öneriyi yalnızca kısıtlar: dinlenme günü dinlenme, kademeli mesafe aynı kalır; tempo ve uzun koşu kolaya döner.
export function nextWorkout(acts: Activity[], freq: number, run: 'normal' | 'easy' | 'easyOrRest' = 'normal', painClearedOn: string | null = null): NextWorkout | null {
  const o = temelOneri(acts, freq, painClearedOn)
  if (!o) return null
  const bacak = bacakGunu(acts)
  if (bacak?.gun === 'bugun' && o.w.tur !== 'dinlen') return { title: 'Bugün koşu yok, yarın koş', detail: RAHAT_TRAINER, why: 'Bugün bacak çalıştın; ağır bacak seansından sonraki 24 saatte koşu zorlaşıyor.', tur: 'dinlen' }
  const why = o.sertKosu ? 'Son 48 saatte sert koşu yaptın; sert günün ardından kolay gün gelir.'
    : sertGun(acts) ? 'Son 48 saatte başka bir sporda yüksek nabza çıktın; sert günün ardından kolay gün gelir.'
    : bacak?.zor ? `Dün bacağı tükenişe yakın çalıştın; toparlanma 48 saate uzayabilir. ${RAHAT_TRAINER}`
    : bacak ? 'Dün bacak çalıştın: tempo değil, kolay koşu.'
    : run === 'easyOrRest' ? 'Kas yorgunluğu ağır: bugün zorlamadan.'
    : run === 'easy' ? 'Kas yorgunluğu orta: sert antrenman bugüne konmaz.' : null
  if (!why || o.w.tur === 'dinlen') return o.w
  const title = !o.sertKosu && !sertGun(acts) && (bacak ? !bacak.zor : run === 'easy') ? 'Kolay koşu' : 'Kolay koşu ya da dinlenme'
  return o.w.tur === 'kademeli' ? { ...o.w, title, why } : { ...o.kolay, title, why }
}

function temelOneri(acts: Activity[], freq: number, painClearedOn: string | null): { w: NextWorkout; kolay: NextWorkout; sertKosu: boolean } | null {
  const today = todayStr()
  const runs = acts.filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0)
  if (!runs.length) return null
  const lim = runLimit(acts)
  // Üst sınır alışılmış mesafeden (trend) gelir. Son 2 haftanın hacmi azsa düşer: tek koşu, haftalık ortalamanın %10 fazlasını (en az 5 km) geçmez.
  const last14 = runs.filter((a) => daysBetween(activityDate(a), today) <= 14) // 14 dahil: haftada 1 koşan iki koşuyla sayılsın
  const weekly14 = last14.reduce((s, a) => s + a.distance_m!, 0) / 1000 / 2
  // Uzun mesafe ayrıca düzenli haftalarla hak edilir (longRunRight).
  const weeks = regularWeeks(runs.map(activityDate), today, freq)
  const { habitKm, ego } = habitTrend(sortedRuns(runs), today, freq, painClearedOn)
  const limitKm = floor1(Math.min(lim?.limitKm ?? START_KM, growKm(habitKm, Infinity), Math.max(START_KM, weekly14 * 1.1), earnedKm(weeks)))
  const bounds = zoneBounds(acts)
  const easyZ = zoneRange(bounds, 0, 1)
  const thrZ = zoneRange(bounds, 2)
  const highZ = zoneRange(bounds, 3)
  const quality = (a: Activity) => {
    const t = trainingTags(a, bounds).tags
    return t.some((x) => x.label === 'Eşik' || x.label === 'VO2max')
  }
  const last28 = runs.filter((a) => daysBetween(activityDate(a), today) < 28)
  const easyKm = Math.min(limitKm, Math.round((last28.length ? median(last28.map((a) => a.distance_m! / 1000)) : limitKm) * 2) / 2)
  const longKm = limitKm
  const easy = (): NextWorkout => ({ title: 'Kolay koşu', detail: `Kolay tempo (${easyZ}), ~${fmt1(easyKm)} km.`, why: '' })

  const sorted = [...runs].sort((a, b) => (activityDate(a) < activityDate(b) ? -1 : activityDate(a) > activityDate(b) ? 1 : 0))
  let justBack = false
  for (let i = sorted.length - 1; i > 0; i--) {
    if (daysBetween(activityDate(sorted[i - 1]), activityDate(sorted[i])) > 14) {
      justBack = daysBetween(activityDate(sorted[i]), today) <= 14
      break
    }
  }

  const latest = sorted[sorted.length - 1]
  const since = daysBetween(activityDate(latest), today)
  const sar = (w: NextWorkout) => ({ w, kolay: easy(), sertKosu: since < 2 && quality(latest) })
  const f = Math.min(4, Math.max(1, Math.round(freq)))
  const slots = ({ 1: ['karma'], 2: ['esik', 'uzun'], 3: ['esik', 'uzun', 'kolay'], 4: ['kalite', 'uzun', 'kolay', 'kolay'] } as Record<number, string[]>)[f]
  const mon = weekStart(today)
  const thisWeek = runs.filter((a) => activityDate(a) >= mon)
  if (thisWeek.length >= f) {
    return sar({ title: 'Bu haftanın koşuları tamam', detail: 'Dinlenme, kuvvet ya da esneklik çalışması.', why: `Haftada ${f} koşu hedefine ulaştın.`, tur: 'dinlen' })
  }
  // Yeni dönüş, 4'ten az düzenli hafta ya da az hacim/sıklık: önce hacim, sonra hız (Warden 2021). Tempo antrenmanı ve uzun mesafe yok, azar azar artan kolay koşu.
  if (ego || justBack || weeks < 4 || last14.length < Math.min(4, 2 * f) || (f > 1 && limitKm < 8)) {
    // 8 km ve üstünde her koşu uzun olmasın: son 6 günde sınıra yakın koşulduysa sıradaki kısa.
    const short = limitKm >= 8 && runs.some((a) => daysBetween(activityDate(a), today) < 6 && a.distance_m! / 1000 >= limitKm * 0.8)
    const upTo = short ? floor1(limitKm * 0.65) : ego ? floor1(limitKm * 0.8) : limitKm
    const min = runMinutes(acts, fromKm(upTo), upTo)
    const range = `kolay tempo (${easyZ}), ${fmtKmRange(fromKm(upTo), upTo)}${min ? `, ${min}` : ''}`
    const why = ego
      ? `Son koşun ${fmt1(ego)} km, alıştığın mesafenin çok üstünde. Bir gün fazla dinlen, sıradaki kısa; trend bu koşuyla sıçramaz.`
      : short
      ? 'Bu haftanın uzun koşusunu yaptın; sıradaki kısa ve kolay, uzun olan haftada bir.'
      : justBack
      ? 'Aradan sonraki ilk 2 hafta: sadece kolay koşu, azar azar artarak. Önce tendon ve eklemler, sonra yoğunluk.'
      : 'Temel dönemi: düzenli koş, mesafeyi azar azar artır. Tempo antrenmanı 4 düzenli haftadan sonra.'
    const left = (ego ? 3 : 2) - since
    return sar(left > 0
      ? { title: left > 1 ? `Dinlen, ${left} gün sonra koş` : 'Bugün dinlen, yarın koş', detail: `Sıradaki koşu: ${range}.`, why, tur: 'dinlen' }
      : { title: 'Bugün koş', detail: range[0].toUpperCase() + range.slice(1) + '.', why, tur: 'kademeli' })
  }
  if (f <= 3 && since < 2) {
    return sar({ title: 'Bugün dinlen', detail: 'Dinlenme, kuvvet ya da esneklik çalışması.', why: 'Koşular arasında en az bir boş gün.', tur: 'dinlen' })
  }
  const isQ = (s: string) => s === 'esik' || s === 'kalite' || s === 'karma'
  const take = (...order: ((s: string) => boolean)[]) => {
    for (const m of order) {
      const i = slots.findIndex(m)
      if (i >= 0) { slots.splice(i, 1); return }
    }
  }
  const longMin = Math.max(8, 0.8 * habitKm)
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
      return sar({ title: 'VO2max antrenmanı', detail: `15 dk kolay ısınma, 5×3 dk yüksek tempo (${highZ}), aralarda 2 dk yavaş koşu, 10 dk soğuma.`, why: 'Haftanın kalite antrenmanı; eşik ile dönüşümlü.' })
    }
    return sar({ title: 'Eşik antrenmanı', detail: `15 dk kolay ısınma, 3×8 dk eşik tempo (${thrZ}), aralarda 2 dk yavaş koşu, 10 dk soğuma.`, why: 'Haftanın kalite antrenmanı: zorlayan ama sürdürülebilir tempo.' })
  }
  if (slot === 'karma') {
    return sar({ title: 'Kolay koşu + kısa eşik', detail: `Kolay tempo (${easyZ}) içinde 2×8 dk eşik (${thrZ}), toplam ~${fmt1(easyKm)} km.`, why: 'Haftada tek koşuda kondisyonu korumanın anahtarı yoğunluğu korumak (Spiering ve ark. 2021).' })
  }
  if (slot === 'uzun') {
    return sar({ title: 'Uzun koşu', detail: `Kolay tempo (${easyZ}), en fazla ${fmt1(longKm)} km.`, why: 'Haftanın uzun koşusu: süreklilik için. Sınır, alıştığın mesafenin %10 fazlası; son 2 haftada az koştuysan ya da düzenli hafta sayın azsa daha düşük.' })
  }
  return sar({ ...easy(), why: 'Haftalık koşuların çoğu kolay olmalı (~%80; Seiler 2010).' })
}
