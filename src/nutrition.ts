import { addDays, daysBetween } from './date'
import type { TrendPoint } from './trend'

// Beslenme hesapları (saf fonksiyonlar, React yok).

export type Macros = { kcal: number; protein: number; carb: number; fat: number }

const r1 = (n: number) => Math.round(n * 10) / 10

// Besinin 100 g (ml) değerlerinden, verilen gram için değerler (1 ondalık).
export function entryValues(food: Macros, grams: number): Macros {
  const k = grams / 100
  return { kcal: r1(food.kcal * k), protein: r1(food.protein * k), carb: r1(food.carb * k), fat: r1(food.fat * k) }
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
  sex?: string | null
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

// Ölçülen günlük harcama: ortalama alım + ana kilo değişiminin kalori karşılığı.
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
  const lost = pts[0].trend - pts[weighIns - 1].trend // kg, kilo verirken eksi değil artı
  const kcal = Math.round((avg + (lost * KCAL_PER_KG) / spanDays) / 10) * 10
  return { ready: true, kcal, logged, windowDays: WINDOW_DAYS }
}

export const suggestedProtein = (anaKilo: number) => Math.round(1.6 * anaKilo)

export type Targets = {
  kcal: number | null
  protein: number | null
  sugKcal: number | null // ölçüme dayalı öneri; ölçüm hazır değilse null
  sugProtein: number | null
  measure: Measurement
  floored: boolean // öneri güvenli alt sınıra çekildiyse
}

export function targetsFor(p: NutritionProfile | null, anaKilo: number | null, measure: Measurement): Targets {
  const sp = anaKilo != null ? suggestedProtein(anaKilo) : null
  const raw =
    measure.ready && anaKilo != null
      ? Math.round((measure.kcal + (weeklyRateFromGoal(anaKilo, p?.goal_kg ?? null, p?.pace_pct ?? null).kgPerWeek * KCAL_PER_KG) / 7) / 10) * 10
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
