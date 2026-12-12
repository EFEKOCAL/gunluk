import { supabase, type Food, type MealEntry, type Portion } from '../../supabase'
import { addDays, todayStr } from '../../date'

export const MAX_MEAL = 20
export const mealLabel = (n: number) => `${n}. öğün`

export const ENTRY_COLS = 'id,date,meal,food_id,name,amount,unit_label,grams,kcal,protein,carb,fat,approx'

const num = (x: unknown) => (x == null ? null : Number(x))

// Türkçe karakter ve harf boyutu duyarsız karşılaştırma için: "Osmancık" -> "osmancik".
export function norm(s: string): string {
  return s
    .replace(/[İI]/g, 'i')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
}

type FoodRow = Record<string, unknown>

export function rowToFood(r: FoodRow): Food {
  const portions = Array.isArray(r.portions) ? (r.portions as Portion[]) : []
  return {
    id: r.id as string,
    user_id: (r.user_id as string | null) ?? null,
    name: r.name as string,
    unit: r.unit === 'ml' ? 'ml' : 'g',
    kcal: Number(r.kcal),
    protein: Number(r.protein),
    carb: Number(r.carb),
    fat: Number(r.fat),
    portions: portions.map((p) => ({ ad: String(p.ad), g: Number(p.g) })),
    approx: Boolean(r.approx),
    source: (r.source as string | null) ?? null,
  }
}

export function rowToEntry(r: FoodRow): MealEntry {
  return {
    id: r.id as string,
    date: r.date as string,
    meal: Number(r.meal),
    food_id: (r.food_id as string | null) ?? null,
    name: r.name as string,
    amount: num(r.amount),
    unit_label: (r.unit_label as string | null) ?? null,
    grams: num(r.grams),
    kcal: Number(r.kcal),
    protein: Number(r.protein),
    carb: Number(r.carb),
    fat: Number(r.fat),
    approx: Boolean(r.approx),
  }
}

// Tüm görünür besinler (kendi + herkese açık). Supabase tek istekte 1000 satır verdiği için sayfalanır.
export async function loadFoods(): Promise<{ foods: Food[]; error: string }> {
  const out: Food[] = []
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('foods')
      .select('id,user_id,name,unit,kcal,protein,carb,fat,portions,approx,source')
      .order('name', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) return { foods: [], error: 'Besinler yüklenemedi: ' + error.message }
    out.push(...(data ?? []).map(rowToFood))
    if (!data || data.length < PAGE) break
  }
  return { foods: out, error: '' }
}

export type LastAmount = { amount: number; unit_label: string }

// Son 60 günde besin başına kullanım sayısı ve en son girilen miktar (tek sorgu).
export async function loadFreq(): Promise<{ freq: Map<string, number>; last: Map<string, LastAmount>; error: string }> {
  const since = addDays(todayStr(), -60)
  const { data, error } = await supabase
    .from('meal_entries')
    .select('food_id,amount,unit_label')
    .gte('date', since)
    .not('food_id', 'is', null)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(5000)
  const freq = new Map<string, number>()
  const last = new Map<string, LastAmount>()
  if (error) return { freq, last, error: 'Kullanım sıklığı yüklenemedi: ' + error.message }
  for (const r of data ?? []) {
    const id = r.food_id as string
    freq.set(id, (freq.get(id) ?? 0) + 1)
    // Sıra yeniden eskiye: besin için ilk görülen kayıt en sonuncusudur.
    if (!last.has(id) && r.amount != null && r.unit_label) last.set(id, { amount: Number(r.amount), unit_label: r.unit_label as string })
  }
  return { freq, last, error: '' }
}

// [from, to] aralığındaki (dahil) günlük kalori toplamları; harcama ölçümü için. Sayfalanır (1000 satır sınırı).
export async function loadIntakeDays(from: string, to: string): Promise<{ days: { date: string; kcal: number }[]; error: string }> {
  const totals = new Map<string, number>()
  const PAGE = 1000
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await supabase
      .from('meal_entries')
      .select('date,kcal')
      .gte('date', from)
      .lte('date', to)
      .order('id', { ascending: true })
      .range(start, start + PAGE - 1)
    if (error) return { days: [], error: 'Kalori kayıtları yüklenemedi: ' + error.message }
    for (const r of data ?? []) totals.set(r.date as string, (totals.get(r.date as string) ?? 0) + Number(r.kcal))
    if (!data || data.length < PAGE) break
  }
  return { days: [...totals].map(([date, kcal]) => ({ date, kcal })), error: '' }
}

// Porsiyon seçenekleri: temel birim (1) ve besinin porsiyonları.
export function unitOptions(food: Food): { label: string; unitLabel: string; per: number }[] {
  return [
    { label: food.unit, unitLabel: food.unit, per: 1 },
    ...food.portions.map((p) => ({ label: `${p.ad} (${p.g.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} ${food.unit})`, unitLabel: p.ad, per: p.g })),
  ]
}
