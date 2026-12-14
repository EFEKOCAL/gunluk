import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { fetchAllPages } from '../lib/fetchAll'

export const WATER_KEY = ['water'] as const

export type WaterLog = { id: string; ml: number; created_at: string | null }

// O günün kayıtları (eskiden yeniye).
export function useWater(date: string) {
  return useQuery({
    queryKey: [...WATER_KEY, date],
    queryFn: async (): Promise<WaterLog[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('water_logs').select('id,ml,created_at').eq('date', date).order('created_at', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Su yüklenemedi: ' + error.message)
      return data.map((r) => ({ id: String(r.id), ml: Number(r.ml), created_at: (r.created_at as string | null) ?? null }))
    },
  })
}

function useWrite<V>(fn: (v: V) => PromiseLike<{ error: { message: string } | null }>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const { error } = await fn(v)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: WATER_KEY }),
  })
}

export const useAddWater = () => useWrite((v: { date: string; ml: number }) => supabase.from('water_logs').insert(v))
export const useDeleteWater = () => useWrite((id: string) => supabase.from('water_logs').delete().eq('id', id))
