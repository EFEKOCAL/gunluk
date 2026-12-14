import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { fetchAllPages } from '../lib/fetchAll'
import type { SleepLog } from '../sleep'

export const SLEEP_KEY = ['sleep'] as const

const COLS = 'id,date,bed_time,wake_time,quality'
const toLog = (r: Record<string, unknown>): SleepLog => ({
  id: String(r.id),
  date: String(r.date),
  bed_time: String(r.bed_time).slice(0, 5),
  wake_time: String(r.wake_time).slice(0, 5),
  quality: r.quality == null ? null : Number(r.quality),
})

// O gün uyanılan uyku (yoksa null).
export function useSleep(date: string) {
  return useQuery({
    queryKey: [...SLEEP_KEY, date],
    queryFn: async (): Promise<SleepLog | null> => {
      const { data, error } = await supabase.from('sleep_logs').select(COLS).eq('date', date).maybeSingle()
      if (error) throw new Error('Uyku yüklenemedi: ' + error.message)
      return data ? toLog(data as Record<string, unknown>) : null
    },
  })
}

// [from, to] aralığı (dahil), eskiden yeniye.
export function useSleepRange(from: string, to: string) {
  return useQuery({
    queryKey: [...SLEEP_KEY, 'range', from, to],
    queryFn: async (): Promise<SleepLog[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('sleep_logs').select(COLS).gte('date', from).lte('date', to).order('date', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Uyku yüklenemedi: ' + error.message)
      return data.map(toLog)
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
    onSuccess: () => qc.invalidateQueries({ queryKey: SLEEP_KEY }),
  })
}

export const useSaveSleep = () =>
  useWrite((v: { date: string; bed_time: string; wake_time: string; quality: number | null }) =>
    supabase.from('sleep_logs').upsert(v, { onConflict: 'user_id,date' }),
  )
export const useDeleteSleep = () => useWrite((date: string) => supabase.from('sleep_logs').delete().eq('date', date))
