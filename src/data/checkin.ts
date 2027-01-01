import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { fetchAllPages } from '../lib/fetchAll'
import { NORMAL_GUN, bedTarget, normalHesapla, runAdvice, type Checkin } from '../checkin'
import { toMin } from '../sleep'
import { addDays } from '../date'
import { useSleepRange } from './sleep'

export const CHECKIN_KEY = ['day_checkins'] as const

const sayi = (v: unknown) => (v == null ? null : Number(v))
const toCheckin = (r: Record<string, unknown>): Checkin => ({
  id: String(r.id),
  date: String(r.date),
  soreness: r.soreness == null ? null : (Number(r.soreness) as Checkin['soreness']),
  sharp: Boolean(r.sharp),
  sleep_quality: sayi(r.sleep_quality),
  energy: sayi(r.energy),
  stress: sayi(r.stress),
  mood: sayi(r.mood),
})

// [from, to] aralığı (dahil), eskiden yeniye.
export function useCheckins(from: string, to: string) {
  return useQuery({
    queryKey: [...CHECKIN_KEY, from, to],
    queryFn: async (): Promise<Checkin[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('day_checkins').select('*').gte('date', from).lte('date', to).order('date', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Sabah soruları yüklenemedi: ' + error.message)
      return data.map(toCheckin)
    },
  })
}

// Son 28 gün: bugünün yanıtları ve kişisel normal aynı sorgudan.
export const useSonCheckins = (today: string) => useCheckins(addDays(today, 1 - NORMAL_GUN), today)

export function useSaveCheckin() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: Omit<Checkin, 'id'>) => {
      const { error } = await supabase.from('day_checkins').upsert(v, { onConflict: 'user_id,date' })
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHECKIN_KEY }),
  })
}

// Bugünün yoklaması, koşu tavsiyesi ve yatış hedefi. Hata ya da beklemede koşu 'normal': öneriler buna takılmaz.
export function usePusula(today: string) {
  const q = useSonCheckins(today)
  const sleep = useSleepRange(addDays(today, -14), today)
  const logs = sleep.data ?? []
  const last = logs.reduce<(typeof logs)[number] | null>((a, l) => (!a || l.date > a.date ? l : a), null)
  const checkin = q.data?.find((c) => c.date === today) ?? null
  const pending = q.isPending || sleep.isPending
  return {
    checkin,
    son28: q.data ?? [],
    run: runAdvice(q.isError ? null : checkin, normalHesapla(q.data ?? [], today, 'soreness')?.normal),
    bed: bedTarget(logs.filter((l) => l.date > addDays(today, -14))), // son 14 gece
    lastWake: last && last.date >= addDays(today, -2) ? toMin(last.wake_time) : null, // yalnızca taze kayıt
    loggedToday: last?.date === today,
    pending,
    error: q.error,
    sleepError: sleep.error,
  }
}
