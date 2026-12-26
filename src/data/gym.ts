import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { fetchAllPages } from '../lib/fetchAll'
import type { GymSeans } from '../gym'

export const GYM_KEY = ['gym_workouts'] as const

// Bütün seanslar, yeniden eskiye ("geçen sefer" için geçmişin tamamı gerekir; satır sayısı azdır).
export function useGym() {
  return useQuery({
    queryKey: GYM_KEY,
    queryFn: async (): Promise<GymSeans[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('gym_workouts').select('id,date,started_at,exercises').order('started_at', { ascending: false }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Gym defteri yüklenemedi: ' + error.message)
      return data.map((r) => ({ id: String(r.id), date: String(r.date), started_at: String(r.started_at), exercises: Array.isArray(r.exercises) ? (r.exercises as GymSeans['exercises']) : [] }))
    },
  })
}

function useYaz<V>(fn: (v: V) => PromiseLike<{ error: { message: string } | null }>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const { error } = await fn(v)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: GYM_KEY }),
  })
}
export const useSaveGym = () => useYaz((g: GymSeans) => supabase.from('gym_workouts').upsert(g, { onConflict: 'id' }))
export const useDeleteGym = () => useYaz((id: string) => supabase.from('gym_workouts').delete().eq('id', id))
