import { useQuery } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { addDays, parseDate } from '../date'
import { fetchAllPages } from '../lib/fetchAll'
import { SESSION_COLS, toSession, type Session } from '../study'
import { ACTIVITY_COLUMNS, toActivity, type Activity } from '../strava'
import type { MealRow, WaterRow } from '../week'

// [from, to] aralığındaki öğün kalemleri, su kayıtları ve çalışma oturumları (haftalık özet).
export function useWeekRows(from: string, to: string) {
  return useQuery({
    queryKey: ['week', 'rows', from, to],
    staleTime: 0, // Kendine Gel dışarıdan blok ekler
    queryFn: async (): Promise<{ meals: MealRow[]; water: WaterRow[]; sessions: Session[] }> => {
      const [m, w, s] = await Promise.all([
        fetchAllPages<Record<string, unknown>>(() =>
          supabase.from('meal_entries').select('id,date,kcal,protein,fiber').gte('date', from).lte('date', to).order('date', { ascending: true }).order('id', { ascending: true }),
        ),
        fetchAllPages<Record<string, unknown>>(() =>
          supabase.from('water_logs').select('id,date,ml').gte('date', from).lte('date', to).order('date', { ascending: true }).order('id', { ascending: true }),
        ),
        fetchAllPages<Record<string, unknown>>(() =>
          supabase
            .from('study_sessions')
            .select(SESSION_COLS)
            .gte('started_at', parseDate(from).toISOString())
            .lt('started_at', parseDate(addDays(to, 1)).toISOString())
            .order('started_at', { ascending: true })
            .order('id', { ascending: true }),
        ),
      ])
      const bad = m.error ?? w.error ?? s.error
      if (bad) throw new Error('Haftalık veri yüklenemedi: ' + bad.message)
      return {
        meals: m.data.map((r) => ({ date: String(r.date), kcal: Number(r.kcal), protein: Number(r.protein), fiber: r.fiber == null ? null : Number(r.fiber) })),
        water: w.data.map((r) => ({ date: String(r.date), ml: Number(r.ml) })),
        sessions: s.data.map(toSession),
      }
    },
  })
}

// Tüm etkinlikler (kondisyon/yorgunluk serisi geçmişten birikir; Spor sayfasıyla aynı sorgu).
export function useAllActivities() {
  return useQuery({
    queryKey: ['week', 'activities'],
    queryFn: async (): Promise<Activity[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('activities').select(ACTIVITY_COLUMNS).order('start_date_local', { ascending: false }).order('id', { ascending: false }),
      )
      if (error) throw new Error('Spor yüklenemedi: ' + error.message)
      return data.map(toActivity)
    },
  })
}
