import { useQuery } from '@tanstack/react-query'
import { supabase } from '../supabase'

export const TEMPLATES_KEY = ['meal-templates'] as const

export type TemplateItem = {
  food_id: string | null
  name: string
  amount: number | null
  unit_label: string | null
  grams: number | null
  kcal: number
  protein: number
  carb: number
  fat: number
  fiber: number | null
  approx: boolean
}
export type MealTemplate = { id: string; name: string; items: TemplateItem[]; kcal: number; protein: number }

const ITEM_COLS = 'position,food_id,name,amount,unit_label,grams,kcal,protein,carb,fat,fiber,approx'
const n = (x: unknown) => (x == null ? null : Number(x))

// Kayıtlı öğün şablonları ve kalemleri (tek istek).
export function useTemplates() {
  return useQuery({
    queryKey: TEMPLATES_KEY,
    queryFn: async (): Promise<MealTemplate[]> => {
      const { data, error } = await supabase
        .from('meal_templates')
        .select(`id,name,meal_template_items(${ITEM_COLS})`)
        .order('name', { ascending: true })
      if (error) throw new Error('Şablonlar yüklenemedi: ' + error.message)
      return (data ?? []).map((t) => {
        const rows = ((t.meal_template_items ?? []) as unknown as Record<string, unknown>[]).slice().sort((a, b) => Number(a.position) - Number(b.position))
        const items: TemplateItem[] = rows.map((r) => ({
          food_id: (r.food_id as string | null) ?? null,
          name: r.name as string,
          amount: n(r.amount),
          unit_label: (r.unit_label as string | null) ?? null,
          grams: n(r.grams),
          kcal: Number(r.kcal),
          protein: Number(r.protein),
          carb: Number(r.carb),
          fat: Number(r.fat),
          fiber: n(r.fiber),
          approx: Boolean(r.approx),
        }))
        return { id: t.id as string, name: t.name as string, items, kcal: items.reduce((s, i) => s + i.kcal, 0), protein: items.reduce((s, i) => s + i.protein, 0) }
      })
    },
  })
}
