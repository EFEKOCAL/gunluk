import { useQuery } from '@tanstack/react-query'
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
