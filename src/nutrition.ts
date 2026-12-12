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

export const RATES = [-1, -0.75, -0.5, -0.25, 0, 0.25] as const

export type NutritionProfile = {
  sex: 'erkek' | 'kadin' | null
  height_cm: number | null
  birth_date: string | null
  activity_level: number | null
  target_rate: number | null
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
  if (!p || anaKilo == null || !p.sex || !p.height_cm || !p.birth_date || p.activity_level == null || p.target_rate == null) return null
  const act = ACTIVITY.find((a) => a.level === p.activity_level)
  if (!act) return null
  const raw = bmr(p.sex, anaKilo, p.height_cm, ageOf(p.birth_date)) * act.factor + (p.target_rate * 7700) / 7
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
  if (p?.target_rate == null) missing.push('hedef hız')
  return {
    kcal: p?.kcal_target ?? sk?.kcal ?? null,
    protein: p?.protein_target ?? sp,
    clamped: p?.kcal_target == null && Boolean(sk?.clamped),
    sugKcal: sk?.kcal ?? null,
    sugProtein: sp,
    missing,
  }
}
