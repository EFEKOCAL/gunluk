import { useQuery } from '@tanstack/react-query'
import { loadFoods, loadFreq } from '../pages/food/foodData'

export const FOODS_KEY = ['foods'] as const
export const USAGE_KEY = ['usage'] as const

// Görünür tüm besinler (kendi + herkese açık). Arama istemcide yapılır.
export function useFoods() {
  return useQuery({
    queryKey: FOODS_KEY,
    queryFn: async () => {
      const r = await loadFoods()
      if (r.error) throw new Error(r.error)
      return r.foods
    },
  })
}

// Son 60 gün: besin başına kullanım sayısı ve en son miktar (food_usage RPC).
export function useFoodUsage() {
  return useQuery({
    queryKey: USAGE_KEY,
    queryFn: async () => {
      const r = await loadFreq()
      if (r.error) throw new Error(r.error)
      return { freq: r.freq, last: r.last }
    },
  })
}
