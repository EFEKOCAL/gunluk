import { useQuery } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { loadIntakeDays } from '../pages/food/foodData'

export const INTAKE_KEY = ['intake'] as const

// [from, to] günlük kalori toplamları (daily_intake RPC).
export function useIntake(from: string, to: string) {
  return useQuery({
    queryKey: [...INTAKE_KEY, from, to],
    queryFn: async () => {
      const r = await loadIntakeDays(from, to)
      if (r.error) throw new Error(r.error)
      return r.days
    },
  })
}

// Seçili günün "kayıt eksik" işareti (day_flags). Anahtarı INTAKE_KEY ile başladığı için aynı invalidate ikisini de yeniler.
export function useDayIncomplete(date: string) {
  return useQuery({
    queryKey: [...INTAKE_KEY, 'flag', date],
    queryFn: async () => {
      const { data, error } = await supabase.from('day_flags').select('incomplete').eq('date', date).maybeSingle()
      if (error) throw new Error(error.message)
      return data?.incomplete === true
    },
  })
}
