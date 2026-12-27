// Spor: antrenman yükü, yoğunluk dağılımı ve koşu hesapları (saf; React yok).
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

export const STRENGTH_TYPES = ['WeightTraining', 'Crossfit']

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

// Tek koşu tavanı, düzenli koşulan hafta sayısına göre (0, 1, 2 … hafta) ve en çok 10 km: amaç dayanıklı vücut, maraton değil
// (kullanıcı kararı, 27 Aralık 2026). Kanıtlanmış eşik değil, varsayım.
export const EN_UZUN_KM = 10
const EARNED_KM = [6, 7, 8]
const earnedKm = (weeks: number) => EARNED_KM[weeks] ?? EN_UZUN_KM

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

// Düzenli hafta: en az 3 koşu (kullanıcı haftada 1 ya da 2 koşu seçtiyse o kadar).
const haftaKosu = (freq: number) => Math.min(3, Math.max(1, Math.round(freq)))

// d gününden önce kaç hafta düzenli koşulmuş. Hafta pazartesi–pazar, grafikteki kutularla aynı; aynı günün koşuları bir sayılır.
// Süren hafta yalnızca dolduysa sayılır. Arada bir eksik hafta affedilir ama sayılmaz; 14 günden uzun ara sayacı sıfırlar.
function regularWeeks(dates: string[], d: string, freq: number): number {
  const since = addDays(d, -100)
  const gunler = [...new Set(dates.filter((x) => x >= since && x < d))].sort()
  if (!gunler.length || dayGap(gunler[gunler.length - 1], d) > 14) return 0
  let i = gunler.length - 1
  while (i > 0 && dayGap(gunler[i - 1], gunler[i]) <= 14) i--
  const say = new Map<string, number>()
  gunler.slice(i).forEach((x) => { const w = weekStart(x); say.set(w, (say.get(w) ?? 0) + 1) })
  const need = haftaKosu(freq)
  const ilk = weekStart(gunler[i])
  const bu = weekStart(d)
  let n = 0
  let missed = 0
  for (let w = bu; w >= ilk; w = addDays(w, -7)) {
    if ((say.get(w) ?? 0) >= need) n++
    else if (w !== bu && ++missed > 1) break
  }
  return n
}

// Diz ağrısı notu son 4 haftada kapandıysa mesafe yeniden kurulur: ilk koşu en çok 5 km, sonra notun kapanmasından beri
// ulaşılan mesafeden normal adımla artar. Not yoksa sınır yok.
function agriSiniri(runs: Activity[], today: string, clearedOn: string | null): number {
  if (!clearedOn || dayGap(clearedOn, today) >= 28) return Infinity
  const sonra = runs.filter((a) => activityDate(a) > clearedOn).map((a) => a.distance_m! / 1000)
  return sonra.length ? growKm(Math.max(...sonra), Infinity) : START_KM
}

// Önerilen mesafenin dayandığı sınır; ekranda gösterilmez (ekrandaki koşu trendi haftalık hacimdir: kosuHaftalari).
// - Önerilen sınırda kalan koşu trendi o mesafeye taşır; kısa kolay koşu düşürmez.
// - Sınırı %10'dan fazla aşan koşu (ego) yalnızca farkın onda biri kadar sayılır (fark en çok trendin yarısı, 4 günde bir).
// - Son 4 haftada (aradan beri) en az 3 kez ağrısız koşulan mesafe alışılmış sayılır, ego değildir; trend ona bir anda değil,
//   her koşuda normal artış adımıyla yaklaşır ve düzenli hafta tavanını aşmaz. Diz ağrısı notu kapanmadan önceki koşular kanıt sayılmaz.
// - 10 gün boyunca sınırın %80'ine varan koşu yoksa sınır her gün %2 düşer; 14 günden uzun ara baştan başlatır.
// Katsayılar varsayımdır. ego: son koşu sınırı aştıysa o koşunun mesafesi.
function habitTrend(sorted: Activity[], ref: string, freq: number, painClearedOn: string | null): { habitKm: number; ego: number | null } {
  const dates = sorted.map(activityDate)
  let i0 = 0
  dates.forEach((d, i) => { if (i && dayGap(dates[i - 1], d) > 14) i0 = i })
  const ara = i0 // aradan önceki koşular kanıt sayılmaz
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
    const kanit = sorted.filter((_, j) => j >= ara && (j === i || (j < i && dates[j] >= month && (!painClearedOn || painClearedOn > d || dates[j] > painClearedOn)))).map((a) => a.distance_m! / 1000).sort((a, b) => b - a)
    const olagan = kanit[2] ?? 0 // en az 3 kez ulaşılan mesafe
    const asti = km > allowed * 1.1
    ego = asti && km * 0.9 > olagan ? km : null
    if (asti && olagan > habit) habit = Math.max(habit, Math.min(olagan, allowed))
    else if (asti) {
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

// Önerinin sınırı (sinirKm) ve uzun koşu tavanı.
export function runTrend(acts: Activity[], freq: number, painClearedOn: string | null = null): { sinirKm: number; ego: number | null; weeks: number; capKm: number; need: number } | null {
  const today = todayStr()
  const runs = sortedRuns(acts)
  if (!runs.length || daysBetween(activityDate(runs[runs.length - 1]), today) > 14) return null
  const weeks = regularWeeks(runs.map(activityDate), addDays(today, 1), freq) // bugünkü koşu da sayılır, kutular gibi
  const { habitKm: sinirKm, ego } = habitTrend(runs, today, freq, painClearedOn)
  return { sinirKm, ego, weeks, capKm: earnedKm(weeks), need: haftaKosu(freq) }
}

// Koşu trendi: bugünün haftasıyla biten son `kac` hafta (pazartesi–pazar).
// gun: koşulan gün sayısı (kutular). km: haftanın toplamı. hacim: haftanın son gününde (bu haftada bugün) biten 28 günün haftalık ortalaması.
export type KosuHaftasi = { hafta: string; kosular: number[]; gun: number; km: number; hacim: number }
export function kosuHaftalari(acts: Activity[], kac = 13): KosuHaftasi[] {
  const today = todayStr()
  const runs = sortedRuns(acts).map((a) => ({ d: activityDate(a), km: a.distance_m! / 1000 }))
  const topla = (from: string, to: string) => runs.filter((r) => r.d >= from && r.d <= to).map((r) => r.km)
  const sum = (l: number[]) => l.reduce((t, x) => t + x, 0)
  return Array.from({ length: kac }, (_, i) => {
    const hafta = addDays(weekStart(today), -7 * (kac - 1 - i))
    const pazar = addDays(hafta, 6)
    const son = pazar < today ? pazar : today
    const kosular = topla(hafta, son)
    const gun = new Set(runs.filter((r) => r.d >= hafta && r.d <= son).map((r) => r.d)).size
    return { hafta, kosular, gun, km: sum(kosular), hacim: sum(topla(addDays(son, -27), son)) / 4 }
  })
}

const sortedRuns = (acts: Activity[]) => acts
  .filter((a) => ALL_RUN_TYPES.includes(a.sport_type) && (a.distance_m ?? 0) > 0)
  .sort((a, b) => a.start_date_local.localeCompare(b.start_date_local))

// Mesafe aralığının yaklaşık süresi: son 10 koşunun ortanca temposuyla. 14 günden uzun aradan önceki koşular sayılmaz:
// aradan sonra tempo düşer, eski tempo hızlanmaya iter.
export function runMinutes(acts: Activity[], from: number, to: number): string | null {
  const runs = sortedRuns(acts).reverse()
  const ara = runs.findIndex((a, i) => dayGap(activityDate(a), i ? activityDate(runs[i - 1]) : todayStr()) > 14)
  const paces = (ara < 0 ? runs : runs.slice(0, ara))
    .filter((a) => a.distance_m! >= 1000 && (a.moving_time_s ?? 0) > 0)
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
  const targetKm = Math.min(EN_UZUN_KM, Math.max(MIN_TARGET_KM, baseKnown ? floor1(median(base)) : 0))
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
  const agri = agriSiniri(runs, today, painClearedOn)
  if (km > agri) km = habit = agri
  const steps: ReturnPlan['steps'] = []
  let left = 0
  for (;;) {
    left++
    if (steps.length < 5) steps.push({ date, fromKm: fromKm(km), km })
    if (left > 60 || km >= start.targetKm * 0.95 && (active?.n ?? 0) + left >= MIN_PLAN_RUNS) break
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
  1: 'Haftada 1 koşu kaybı yavaşlatır ama kondisyonu tam korumaz.',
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
// Sert gün ve yorgunluk öneriyi yalnızca kısıtlar: dinlenme günü dinlenme, kademeli mesafe aynı kalır; uzun koşu kolaya döner.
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
  const weeks = regularWeeks(runs.map(activityDate), addDays(today, 1), freq)
  const { habitKm, ego } = habitTrend(sortedRuns(runs), today, freq, painClearedOn)
  const agri = agriSiniri(runs, today, painClearedOn)
  const limitKm = floor1(Math.min(agri, lim?.limitKm ?? START_KM, growKm(habitKm, Infinity), Math.max(START_KM, weekly14 * 1.1), earnedKm(weeks)))
  const bounds = zoneBounds(acts)
  const easyZ = zoneRange(bounds, 0, 1)
  const quality = (a: Activity) => {
    const t = trainingTags(a, bounds).tags
    return t.some((x) => x.label === 'Eşik' || x.label === 'VO2max')
  }
  // Haftada bir uzun koşu: son 6 günde sınıra yakın koşulduysa sıradaki kısa. 8 km'nin altında koşular birbirine yakındır.
  const uzunVar = limitKm >= 8 && runs.some((a) => daysBetween(activityDate(a), today) < 6 && a.distance_m! / 1000 >= limitKm * 0.8)
  const easyKm = limitKm >= 8 ? floor1(limitKm * 0.65) : limitKm
  const RAHAT = 'Kolay tempo, konuşabilecek kadar rahat'
  const easy = (): NextWorkout => ({ title: 'Kolay koşu', detail: `${RAHAT} (${easyZ}), ~${fmt1(easyKm)} km.`, why: '' })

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
  const mon = weekStart(today)
  const thisWeek = runs.filter((a) => activityDate(a) >= mon)
  if (thisWeek.length >= f) {
    return sar({ title: 'Bu haftanın koşuları tamam', detail: 'Dinlenme, kuvvet ya da esneklik çalışması.', why: `Haftada ${f} koşu hedefine ulaştın.`, tur: 'dinlen' })
  }
  // Yeni dönüş, 4'ten az düzenli hafta ya da az hacim/sıklık: azar azar artan kolay koşu.
  if (ego || justBack || weeks < 4 || last14.length < Math.min(4, 2 * f) || (f > 1 && limitKm < 8)) {
    const upTo = uzunVar ? easyKm : ego ? floor1(limitKm * 0.8) : limitKm
    const min = runMinutes(acts, fromKm(upTo), upTo)
    const range = `kolay tempo, konuşabilecek kadar rahat (${easyZ}), ${fmtKmRange(fromKm(upTo), upTo)}${min ? `, ${min}` : ''}`
    const why = ego
      ? `Son koşun ${fmt1(ego)} km, düzenli koştuğun mesafenin çok üstünde. Bir gün fazla dinlen, sıradaki kısa; öneri bu koşuyla sıçramaz.`
      : agri < Infinity
      ? 'Diz ağrısı notunu yakında kapattın; mesafe kısa başlar, ağrısız koştukça artar.'
      : uzunVar
      ? 'Son günlerde uzun koştun; sıradaki kısa ve kolay, uzun olan haftada bir.'
      : justBack
      ? 'Aradan sonraki ilk 2 hafta: sadece kolay koşu, azar azar artarak. Tendon ve eklemler kalpten yavaş alışır.'
      : 'Temel dönemi: düzenli koş, mesafeyi azar azar artır.'
    const left = (ego ? 3 : 2) - since
    return sar(left > 0
      ? { title: left > 1 ? `Dinlen, ${left} gün sonra koş` : 'Bugün dinlen, yarın koş', detail: `Sıradaki koşu: ${range}.`, why, tur: 'dinlen' }
      : { title: 'Bugün koş', detail: range[0].toUpperCase() + range.slice(1) + '.', why, tur: 'kademeli' })
  }
  if (f <= 3 && since < 2) {
    return sar({ title: 'Bugün dinlen', detail: 'Dinlenme, kuvvet ya da esneklik çalışması.', why: 'Koşular arasında en az bir boş gün.', tur: 'dinlen' })
  }
  if (!uzunVar) {
    return sar({ title: f === 1 ? 'Kolay koşu' : 'Uzun koşu', detail: `${RAHAT} (${easyZ}), en fazla ${fmt1(limitKm)} km.`, why: `Haftada bir koşu biraz daha uzun; en çok ${EN_UZUN_KM} km'ye kadar azar azar artar, orada durur.` })
  }
  return sar({ ...easy(), why: 'Bu haftanın uzun koşusu tamam; kalanlar kısa ve kolay.' })
}
