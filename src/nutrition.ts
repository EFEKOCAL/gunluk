import { addDays, daysBetween } from './date'
import { slopePerDay, type TrendPoint } from './trend'

// Beslenme hesapları (saf fonksiyonlar, React yok).

// fiber: null = bilinmiyor (0 değil).
export type Macros = { kcal: number; protein: number; carb: number; fat: number; fiber: number | null }

const r1 = (n: number) => Math.round(n * 10) / 10

// Besinin 100 g (ml) değerlerinden, verilen gram için değerler (1 ondalık).
export function entryValues(food: Macros, grams: number): Macros {
  const k = grams / 100
  return { kcal: r1(food.kcal * k), protein: r1(food.protein * k), carb: r1(food.carb * k), fat: r1(food.fat * k), fiber: food.fiber == null ? null : r1(food.fiber * k) }
}

// Miktar gösterimi: en fazla 1 ondalık, tr-TR.
export const fmtAmount = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 })

// Haftalık hız seçenekleri: vücut ağırlığının yüzdesi. Önerilen olan pace_pct null iken kullanılır.
export const PACE_VER = [
  { pct: 0.25, label: 'Yavaş' },
  { pct: 0.5, label: 'Önerilen' },
  { pct: 0.75, label: 'Hızlı' },
  { pct: 1, label: 'Çok hızlı' },
] as const
export const PACE_AL = [
  { pct: 0.1, label: 'Yavaş' },
  { pct: 0.25, label: 'Önerilen' },
] as const
export const DEFAULT_PACE = { ver: 0.5, al: 0.25 }

// Hedefe bu kadar kg ya da daha yakınsa koruma sayılır.
const KORU_KG = 1

// Ana kilo ve hedef kilodan yön ve haftalık hız. kgPerWeek işaretli (eksi = verme).
// Hedef yoksa ya da hedefe ulaşıldıysa koruma. Seçenekte olmayan pacePct yerine varsayılan kullanılır.
export function weeklyRateFromGoal(
  anaKilo: number,
  goalKg: number | null,
  pacePct: number | null,
): { mode: 'ver' | 'al' | 'koru'; kgPerWeek: number; pct: number } {
  if (goalKg == null) return { mode: 'koru', kgPerWeek: 0, pct: 0 }
  const diff = anaKilo - goalKg
  if (Math.abs(diff) <= KORU_KG) return { mode: 'koru', kgPerWeek: 0, pct: 0 }
  const mode = diff > 0 ? 'ver' : 'al'
  const opts = mode === 'ver' ? PACE_VER : PACE_AL
  const pct = opts.some((o) => o.pct === pacePct) ? pacePct! : DEFAULT_PACE[mode]
  const kg = (pct * anaKilo) / 100
  return { mode, kgPerWeek: mode === 'ver' ? -kg : kg, pct }
}

export type NutritionProfile = {
  goal_kg: number | null
  pace_pct: number | null
  kcal_target: number | null
  protein_target: number | null
  break_until?: string | null // diyet molası: bu tarihe (dahil) kadar koruma kalorisi
  sex?: string | null
  height_cm?: number | null
}

// Ölçülen harcama için pencere ve yeterlilik eşikleri.
const WINDOW_DAYS = 28
const NEED_LOGGED = 14
const NEED_WEIGHINS = 8
const NEED_SPAN = 14
const KCAL_PER_KG = 7700

export type Measurement =
  | { ready: false; logged: number; weighIns: number; needLogged: number; needWeighIns: number }
  | { ready: true; kcal: number; logged: number; windowDays: number }

// Ölçülen günlük harcama: ortalama alım + kilo değişiminin kalori karşılığı.
// Kilo değişimi: penceredeki (aynı segment) ham tartılara en küçük kareler doğrusunun eğimi (kg/gün);
// kcal = ortalama alım − eğim × 7700. Trend değil ham tartı: üstel trend gerçek kiloyu geriden izler.
// Pencere: bugünden geriye 28 gün, bugün hariç. Yemek kaydı olmayan (kcal 0) ve "kayıt eksik" işaretli günler hesaba girmez.
// Alım ortalaması, kilo değişimiyle aynı aralıktan alınır: ilk tartı günü dahil, son tartı günü hariç
// (pts[0].date <= gün < pts[last].date); böylece iki pencere uyumlu olur.
// Harcama tahmin edilmez; yalnızca yemek kayıtları ve kilo trendinden ölçülür.
export function measuredExpenditure(days: { date: string; kcal: number; incomplete?: boolean }[], trend: TrendPoint[], today: string): Measurement {
  const from = addDays(today, -WINDOW_DAYS)
  const to = addDays(today, -1)
  const inWin = trend.filter((p) => p.date >= from && p.date <= to)
  const seg = inWin.length ? inWin[inWin.length - 1].seg : -1
  const pts = inWin.filter((p) => p.seg === seg)
  const weighIns = pts.length
  const spanDays = weighIns ? daysBetween(pts[0].date, pts[weighIns - 1].date) : 0
  const eaten = weighIns
    ? days.filter((d) => d.date >= pts[0].date && d.date < pts[weighIns - 1].date && d.date >= from && d.date <= to && d.kcal > 0 && !d.incomplete)
    : []
  const logged = eaten.length
  if (logged < NEED_LOGGED || weighIns < NEED_WEIGHINS || spanDays < NEED_SPAN) {
    return { ready: false, logged, weighIns, needLogged: NEED_LOGGED, needWeighIns: NEED_WEIGHINS }
  }
  const avg = eaten.reduce((s, d) => s + d.kcal, 0) / logged
  const slope = slopePerDay(pts) // kg/gün, kilo verirken eksi
  if (slope == null) return { ready: false, logged, weighIns, needLogged: NEED_LOGGED, needWeighIns: NEED_WEIGHINS }
  const kcal = Math.round((avg - slope * KCAL_PER_KG) / 10) * 10
  return { ready: true, kcal, logged, windowDays: WINDOW_DAYS }
}

// Etkin (düzeltilmiş) kilo: boy biliniyor ve BKİ > 25 ise BKİ 25'teki kilo + 0,33 × fazlası; yoksa kilonun kendisi.
export function effectiveWeight(kg: number, heightCm: number | null | undefined): { kg: number; adjusted: boolean } {
  if (heightCm != null && heightCm > 0) {
    const m = heightCm / 100
    const ideal = 25 * m * m
    if (kg / (m * m) > 25) return { kg: ideal + 0.33 * (kg - ideal), adjusted: true }
  }
  return { kg, adjusted: false }
}

// Protein için hazır seçenekler (g/kg, etkin kilo üzerinden).
export const PROTEIN_PRESETS = [
  { perKg: 0.8, label: 'Temel ihtiyaç', note: 'yetişkin RDA/EFSA' },
  { perKg: 1.2, label: 'Hareketli yaşam', note: '' },
  { perKg: 1.6, label: 'Kuvvet antrenmanı', note: 'Morton 2018 meta-analizi' },
  { perKg: 2, label: 'Kilo verirken kası koru', note: 'Helms 2014; açıkta 1,8–2,7' },
] as const

export const suggestedProtein = (anaKilo: number, heightCm?: number | null) =>
  Math.round(1.6 * effectiveWeight(anaKilo, heightCm).kg)

// "Kayıt eksik mi?" kararı: dünün kalorisi, son 28 gündeki (dün hariç) tam kayıtlı günlerin ortancasının %60'ından azsa şüpheli.
// days: [today-28, today-1] aralığı. En az 7 tam gün yoksa, dün zaten eksik işaretliyse ya da kalori 0 ise null.
export function suspectYesterday(
  days: { date: string; kcal: number; incomplete?: boolean }[],
  today: string,
): { kcal: number; usual: number } | null {
  const y = addDays(today, -1)
  const yd = days.find((d) => d.date === y)
  if (!yd || yd.kcal <= 0 || yd.incomplete) return null
  const vals = days
    .filter((d) => d.date >= addDays(today, -28) && d.date < y && d.kcal > 0 && !d.incomplete)
    .map((d) => d.kcal)
    .sort((a, b) => a - b)
  if (vals.length < 7) return null
  const mid = vals.length >> 1
  const median = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2
  return yd.kcal < 0.6 * median ? { kcal: yd.kcal, usual: median } : null
}

export type Targets = {
  kcal: number | null
  protein: number | null
  sugKcal: number | null // ölçüme dayalı öneri; ölçüm hazır değilse null
  sugProtein: number | null
  measure: Measurement
  floored: boolean // öneri güvenli alt sınıra çekildiyse
}

// Diyet molası günleri: break_until dahil, önceki 13 gün (toplam 14 gün).
export const BREAK_DAYS = 14

// today verilirse ve mola sürüyorsa hız 0 (hedef = ölçülen harcama); elle girilmiş kcal_target yine öncelikli.
export function targetsFor(p: NutritionProfile | null, anaKilo: number | null, measure: Measurement, today?: string): Targets {
  const onBreak = today != null && p?.break_until != null && today <= p.break_until && today >= addDays(p.break_until, 1 - BREAK_DAYS)
  const sp = anaKilo != null ? suggestedProtein(anaKilo, p?.height_cm) : null
  const raw =
    measure.ready && anaKilo != null
      ? Math.round((measure.kcal + ((onBreak ? 0 : weeklyRateFromGoal(anaKilo, p?.goal_kg ?? null, p?.pace_pct ?? null).kgPerWeek) * KCAL_PER_KG) / 7) / 10) * 10
      : null
  // Güvenlik tabanı (harcama tahmini değil): bunun altı uzman gözetimi olmadan önerilmez.
  const floor = p?.sex === 'kadin' ? 1200 : 1500
  const sk = raw != null ? Math.max(raw, floor) : null
  return {
    kcal: p?.kcal_target ?? sk,
    protein: p?.protein_target ?? sp,
    sugKcal: sk,
    sugProtein: sp,
    measure,
    floored: raw != null && raw < floor,
  }
}

// Günlük lif hedefi (g): kalori hedefi varsa 14 g / 1000 kcal (IOM 2005), yoksa 25 g (EFSA 2010).
export const fiberTarget = (kcalTarget: number | null) => (kcalTarget != null ? Math.round((14 * kcalTarget) / 1000) : 25)

// Gün kalemlerinin lif toplamı ve lifi bilinmeyen (null) kalem sayısı.
export function fiberTotals(rows: { fiber: number | null }[]): { total: number; unknown: number } {
  return { total: rows.reduce((s, r) => s + (r.fiber ?? 0), 0), unknown: rows.filter((r) => r.fiber == null).length }
}

const BREAK_WINDOW = 56
const BREAK_MIN_WEIGHINS = 16
const BREAK_MIN_SPAN = 49
const BREAK_MIN_RATE = -0.1 // kg/hafta; bundan daha hızlı vermiyorsa öneri yok

// Diyet molası önerisi: 8 haftadır düzenli kilo veriyor mu (MATADOR, Byrne 2018)?
// Pencere: bugünden geriye 56 gün, bugün hariç; ham tartılar, aynı segment (son noktanınki).
// Koşullar: mod 'ver'; eğim ≤ −0,1 kg/hafta; son 28 günün eğimi de < 0; ≥ 16 tartı ve yayılım ≥ 49 gün;
// son moladan beri (break_until + 56 gün) geçmiş.
export function breakSuggestion(mode: 'ver' | 'al' | 'koru' | null, trend: TrendPoint[], breakUntil: string | null | undefined, today: string): boolean {
  if (mode !== 'ver') return false
  if (breakUntil != null && addDays(breakUntil, 56) >= today) return false
  const from = addDays(today, -BREAK_WINDOW)
  const inWin = trend.filter((p) => p.date >= from && p.date < today)
  if (!inWin.length) return false
  const seg = inWin[inWin.length - 1].seg
  const pts = inWin.filter((p) => p.seg === seg)
  if (pts.length < BREAK_MIN_WEIGHINS || daysBetween(pts[0].date, pts[pts.length - 1].date) < BREAK_MIN_SPAN) return false
  const all = slopePerDay(pts)
  if (all == null || all * 7 > BREAK_MIN_RATE) return false
  const recent = slopePerDay(pts.filter((p) => p.date >= addDays(today, -28)))
  return recent != null && recent < 0
}
