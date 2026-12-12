import { parseDate, todayStr } from './date'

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

export const ACTIVITY = [
  { level: 1, label: 'Hareketsiz', factor: 1.2, desc: 'Masa başı iş, az yürüyüş' },
  { level: 2, label: 'Hafif', factor: 1.375, desc: 'Haftada 1-3 gün egzersiz' },
  { level: 3, label: 'Orta', factor: 1.55, desc: 'Haftada 3-5 gün egzersiz' },
  { level: 4, label: 'Çok', factor: 1.725, desc: 'Haftada 6-7 gün ya da ağır fiziksel iş' },
] as const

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
  sex: 'erkek' | 'kadin' | null
  height_cm: number | null
  birth_date: string | null
  activity_level: number | null
  goal_kg: number | null
  pace_pct: number | null
  kcal_target: number | null
  protein_target: number | null
}

// Doğum tarihinden yaş (yerel tarih).
export function ageOf(birth: string, today = todayStr()): number {
  const b = parseDate(birth)
  const t = parseDate(today)
  let age = t.getFullYear() - b.getFullYear()
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) age--
  return age
}

// Mifflin-St Jeor
export function bmr(sex: 'erkek' | 'kadin', kg: number, heightCm: number, age: number): number {
  return 10 * kg + 6.25 * heightCm - 5 * age + (sex === 'erkek' ? 5 : -161)
}

const MIN_KCAL = { erkek: 1500, kadin: 1200 }

// Önerilen günlük kalori; eksik bilgi varsa null. clamped: alt sınıra takıldı.
export function suggestedKcal(p: NutritionProfile | null, anaKilo: number | null): { kcal: number; clamped: boolean } | null {
  if (!p || anaKilo == null || !p.sex || !p.height_cm || !p.birth_date || p.activity_level == null) return null
  const act = ACTIVITY.find((a) => a.level === p.activity_level)
  if (!act) return null
  const raw = bmr(p.sex, anaKilo, p.height_cm, ageOf(p.birth_date)) * act.factor + (weeklyRateFromGoal(anaKilo, p.goal_kg, p.pace_pct).kgPerWeek * 7700) / 7
  const rounded = Math.round(raw / 10) * 10
  const min = MIN_KCAL[p.sex]
  return rounded < min ? { kcal: min, clamped: true } : { kcal: rounded, clamped: false }
}

export const suggestedProtein = (anaKilo: number) => Math.round(1.6 * anaKilo)

export type Targets = {
  kcal: number | null
  protein: number | null
  clamped: boolean // önerilen kalori alt sınıra takıldı (yalnızca öneri kullanılıyorsa anlamlı)
  sugKcal: number | null
  sugProtein: number | null
  missing: string[] // önerilen kalori için eksik bilgiler
}

export function targetsFor(p: NutritionProfile | null, anaKilo: number | null): Targets {
  const sk = suggestedKcal(p, anaKilo)
  const sp = anaKilo != null ? suggestedProtein(anaKilo) : null
  const missing: string[] = []
  if (anaKilo == null) missing.push('kilo kaydı')
  if (!p?.height_cm) missing.push('boy')
  if (!p?.birth_date) missing.push('doğum tarihi')
  if (!p?.sex) missing.push('cinsiyet')
  if (p?.activity_level == null) missing.push('aktivite düzeyi')
  return {
    kcal: p?.kcal_target ?? sk?.kcal ?? null,
    protein: p?.protein_target ?? sp,
    clamped: p?.kcal_target == null && Boolean(sk?.clamped),
    sugKcal: sk?.kcal ?? null,
    sugProtein: sp,
    missing,
  }
}
