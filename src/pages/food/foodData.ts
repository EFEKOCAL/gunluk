import { supabase, type Food, type MealEntry, type Portion } from '../../supabase'
import { fetchAllPages } from '../../lib/fetchAll'

export const MAX_MEAL = 20
export const mealLabel = (n: number) => `${n}. öğün`

export const ENTRY_COLS = 'id,date,meal,food_id,name,amount,unit_label,grams,kcal,protein,carb,fat,fiber,approx'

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
    fiber: num(r.fiber),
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
    fiber: num(r.fiber),
    approx: Boolean(r.approx),
  }
}

// Tüm görünür besinler (kendi + herkese açık). Supabase tek istekte 1000 satır verdiği için sayfalanır.
export async function loadFoods(): Promise<{ foods: Food[]; error: string }> {
  const { data, error } = await fetchAllPages<FoodRow>(() =>
    supabase
      .from('foods')
      .select('id,user_id,name,unit,kcal,protein,carb,fat,fiber,portions,approx,source')
      .order('name', { ascending: true })
      .order('id', { ascending: true }),
  )
  if (error) return { foods: [], error: 'Besinler yüklenemedi: ' + error.message }
  return { foods: data.map(rowToFood), error: '' }
}

export type LastAmount = { amount: number; unit_label: string }

// Son 60 günde besin başına kullanım sayısı ve en son girilen miktar: food_usage RPC (sunucuda gruplanır).
export async function loadFreq(): Promise<{ freq: Map<string, number>; last: Map<string, LastAmount>; error: string }> {
  const freq = new Map<string, number>()
  const last = new Map<string, LastAmount>()
  const { data, error } = await supabase.rpc('food_usage', { p_days: 60 })
  if (error) return { freq, last, error: 'Kullanım sıklığı yüklenemedi: ' + error.message }
  for (const r of (data ?? []) as { food_id: string; uses: number | string; last_amount: number | string | null; last_unit_label: string | null }[]) {
    freq.set(r.food_id, Number(r.uses))
    if (r.last_amount != null && r.last_unit_label) last.set(r.food_id, { amount: Number(r.last_amount), unit_label: r.last_unit_label })
  }
  return { freq, last, error: '' }
}

// [from, to] aralığındaki (dahil) günlük kalori toplamları; harcama ölçümü için: daily_intake RPC.
// incomplete: kullanıcı o günün kaydını "eksik" diye işaretlediyse (day_flags) true.
export async function loadIntakeDays(from: string, to: string): Promise<{ days: { date: string; kcal: number; incomplete: boolean }[]; error: string }> {
  const [rpc, flags] = await Promise.all([
    supabase.rpc('daily_intake', { p_from: from, p_to: to }),
    supabase.from('day_flags').select('date').eq('incomplete', true).gte('date', from).lte('date', to),
  ])
  if (rpc.error) return { days: [], error: 'Kalori kayıtları yüklenemedi: ' + rpc.error.message }
  if (flags.error) return { days: [], error: 'Gün işaretleri yüklenemedi: ' + flags.error.message }
  const bad = new Set((flags.data ?? []).map((f) => String(f.date)))
  return { days: ((rpc.data ?? []) as { date: string; kcal: number | string }[]).map((r) => ({ date: r.date, kcal: Number(r.kcal), incomplete: bad.has(r.date) })), error: '' }
}

// Adı boş ya da yalnızca sayı olan porsiyon ("1") ekranda "adet" olarak görünür.
export function unitName(label: string | null | undefined): string {
  const s = (label ?? '').trim()
  return !s || /^[\d.,\s]+$/.test(s) ? 'adet' : s
}

// Porsiyon seçenekleri: temel birim (1) ve besinin porsiyonları.
export function unitOptions(food: Food): { label: string; unitLabel: string; per: number }[] {
  return [
    { label: food.unit, unitLabel: food.unit, per: 1 },
    ...food.portions.map((p) => ({ label: `${unitName(p.ad)} (${p.g.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} ${food.unit})`, unitLabel: p.ad, per: p.g })),
  ]
}
