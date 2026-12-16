import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { addDays, parseDate } from '../date'
import { fetchAllPages } from '../lib/fetchAll'
import { LOG_COLS, SESSION_COLS, isBlock, localDate, netOf, toSession, withDeltas, type ReadingLog } from '../study'
import { isKneePain } from '../sport'
import { WINDOW_DAYS, type Auto, type Habit, type HabitLog, type Level, type Reminder } from '../habits'

export const HABITS_KEY = ['habits'] as const
const LIST_KEY = [...HABITS_KEY, 'list'] as const
const LOGS_KEY = [...HABITS_KEY, 'logs'] as const
const REM_KEY = [...HABITS_KEY, 'reminders'] as const
export const AUTO_KEY = [...HABITS_KEY, 'auto'] as const // okuma kayıtları değişince (Kitaplar sayfaları) yenilenir

const AUTO_DAYS = 21 // otomatik kaynaklar için son ~3 hafta (öneri 14 günlük pencere kullanır)

// Veri aralıkları: elle loglar ve otomatik kaynaklar. Bugün seçiliyken öneri/tutarlılık için geriye bakılır,
// başka gün seçiliyse yalnızca o gün yüklenir (öneri ve tutarlılık yalnızca bugün hesaplanır).
export function habitRange(date: string, today: string) {
  return date === today
    ? { logsFrom: addDays(today, -WINDOW_DAYS), autoFrom: addDays(today, -AUTO_DAYS), to: today }
    : { logsFrom: date, autoFrom: date, to: date }
}

const toHabit = (r: Record<string, unknown>): Habit => {
  const num = (v: unknown) => (v == null ? null : Number(v))
  const levels = Array.isArray(r.levels) ? (r.levels as Level[]).map((l) => ({ from: String(l.from), target: Number(l.target) })) : []
  return {
    ...(r as unknown as Habit),
    weekdays: Array.isArray(r.weekdays) ? (r.weekdays as unknown[]).map(Number) : [1, 2, 3, 4, 5, 6, 7],
    levels,
    step: num(r.step),
    max_target: num(r.max_target),
    position: Number(r.position ?? 0),
  }
}

// Arşivlenmemiş hedefler: position, created_at sırasıyla.
export function useHabits() {
  return useQuery({
    queryKey: LIST_KEY,
    queryFn: async (): Promise<Habit[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() => supabase.from('habits').select('*').order('id', { ascending: true }))
      if (error) throw new Error('Hedefler yüklenemedi: ' + error.message)
      return data
        .map(toHabit)
        .filter((h) => !h.archived_at)
        .sort((a, b) => a.position - b.position || String(a.created_at).localeCompare(String(b.created_at)))
    },
  })
}

export function useHabitLogs(from: string, to: string) {
  return useQuery({
    queryKey: [...LOGS_KEY, from, to],
    queryFn: async (): Promise<HabitLog[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('habit_logs').select('habit_id,date,value').gte('date', from).lte('date', to).order('date', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Hedef kayıtları yüklenemedi: ' + error.message)
      return data.map((r) => ({ habit_id: String(r.habit_id), date: String(r.date), value: Number(r.value) }))
    },
  })
}

// Seçili gün bugünse: bugüne kadarki yapılmamışlar + bugün yapılmış olanlar (tik atılan gün içinde kaybolmasın).
// Başka gün seçiliyse o günün hepsi.
export function useReminders(date: string, today: string) {
  return useQuery({
    queryKey: [...REM_KEY, date, date === today],
    queryFn: async (): Promise<Reminder[]> => {
      const { data, error } = await fetchAllPages<Reminder>(() => {
        const q = supabase.from('reminders').select('id,date,text,done_at,created_at')
        return (date === today ? q.lte('date', today) : q.eq('date', date)).order('date', { ascending: true }).order('id', { ascending: true })
      })
      if (error) throw new Error('Hatırlatmalar yüklenemedi: ' + error.message)
      return date === today ? data.filter((r) => !r.done_at || r.date === today || localDate(r.done_at) === today) : data
    },
  })
}

// Diz ağrısından söz eden notlar (günü gelmiş olanlar). active: tiklenmemiş; clearedOn: en son tiklenen gün.
export function useKneePain(today: string) {
  return useQuery({
    queryKey: [...REM_KEY, 'knee', today],
    queryFn: async (): Promise<{ active: Reminder[]; clearedOn: string | null }> => {
      const { data, error } = await fetchAllPages<Reminder>(() =>
        supabase.from('reminders').select('id,date,text,done_at,created_at').lte('date', today).order('date', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Diz ağrısı notu kontrol edilemedi: ' + error.message)
      const pains = data.filter((r) => isKneePain(r.text))
      const done = pains.filter((r) => r.done_at).map((r) => localDate(r.done_at!)).sort()
      return { active: pains.filter((r) => !r.done_at), clearedOn: done.length ? done[done.length - 1] : null }
    },
  })
}

// Bugünden sonraki 7 günün hatırlatmaları (Gün sayfasında "Yaklaşan"). Misafir katmanında gt yok: gte(yarın) kullanılır.
export function useUpcomingReminders(today: string, enabled: boolean) {
  return useQuery({
    queryKey: [...REM_KEY, 'upcoming', today],
    enabled,
    queryFn: async (): Promise<Reminder[]> => {
      const { data, error } = await fetchAllPages<Reminder>(() =>
        supabase.from('reminders').select('id,date,text,done_at,created_at').gte('date', addDays(today, 1)).lte('date', addDays(today, 7)).order('date', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Yaklaşan hatırlatmalar yüklenemedi: ' + error.message)
      return data
    },
  })
}

// Aralıktaki günlük Odak net dakikası (Kendine Gel blokları) ve okunan sayfa (day.ts ile aynı kurallar: study.ts).
export function useAutoSources(from: string, to: string) {
  const q = useQuery({
    queryKey: [...AUTO_KEY, from, to],
    staleTime: 0, // Kendine Gel dışarıdan blok ekler
    queryFn: async () => {
      const ss = await fetchAllPages<Record<string, unknown>>(() =>
        supabase
          .from('study_sessions')
          .select(SESSION_COLS)
          .gte('started_at', parseDate(from).toISOString())
          .lt('started_at', parseDate(addDays(to, 1)).toISOString())
          .order('started_at', { ascending: true })
          .order('id', { ascending: true }),
      )
      if (ss.error) throw new Error('Odak yüklenemedi: ' + ss.error.message)
      const focus = new Map<string, number>()
      for (const r of ss.data.map(toSession)) {
        if (isBlock(r)) focus.set(localDate(r.started_at), (focus.get(localDate(r.started_at)) ?? 0) + netOf(r))
      }

      // Okunan sayfa = önceki kayda göre fark (day.ts gibi iki adım): aralıktaki kayıtlar, sonra o kitapların aralıktan önceki son kaydı.
      const inRange = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('reading_logs').select(LOG_COLS).gte('date', from).lte('date', to).order('date', { ascending: true }).order('id', { ascending: true }),
      )
      if (inRange.error) throw new Error('Okuma yüklenemedi: ' + inRange.error.message)
      const rl = inRange.data.map((r) => ({ ...(r as unknown as ReadingLog), page_to: Number(r.page_to) }))
      const pages = new Map<string, number>()
      if (rl.length > 0) {
        const ids = [...new Set(rl.map((l) => l.book_id))]
        const [prev, books] = await Promise.all([
          fetchAllPages<Record<string, unknown>>(() =>
            supabase.from('reading_logs').select(LOG_COLS).in('book_id', ids).lt('date', from).order('date', { ascending: false }).order('id', { ascending: false }),
          ),
          fetchAllPages<{ id: string; start_page: number | string }>(() => supabase.from('books').select('id,start_page').in('id', ids).order('id', { ascending: true })),
        ])
        if (prev.error || books.error) throw new Error('Okuma yüklenemedi: ' + (prev.error ?? books.error)!.message)
        const lastBefore = new Map<string, ReadingLog>() // kitap başına aralıktan önceki son kayıt (liste yeniden eskiye)
        for (const r of prev.data) if (!lastBefore.has(String(r.book_id))) lastBefore.set(String(r.book_id), { ...(r as unknown as ReadingLog), page_to: Number(r.page_to) })
        const starts = new Map(books.data.map((b) => [b.id, Number(b.start_page ?? 0)]))
        for (const l of withDeltas([...lastBefore.values(), ...rl], starts)) if (l.date >= from) pages.set(l.date, (pages.get(l.date) ?? 0) + l.pages)
      }
      return { focus, pages }
    },
  })
  const auto: Auto = useMemo(
    () => ({ focusMin: (d) => q.data?.focus.get(d) ?? 0, pages: (d) => q.data?.pages.get(d) ?? 0 }),
    [q.data],
  )
  return { ...q, auto }
}

// ---------------------------------------------------------------------------
// Mutasyonlar: yazma sonrası tüm 'habits' önekli sorgular yenilenir.
// ---------------------------------------------------------------------------

function useWrite<V>(keys: readonly (readonly string[])[], fn: (v: V) => PromiseLike<{ error: { message: string } | null }>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const { error } = await fn(v)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: k }))),
  })
}

export const useAddReminder = () => useWrite([REM_KEY], (v: { date: string; text: string }) => supabase.from('reminders').insert(v))
export const useDeleteReminder = () => useWrite([REM_KEY], (id: string) => supabase.from('reminders').delete().eq('id', id))
export const useToggleReminder = () =>
  useWrite([REM_KEY], (v: { id: string; done: boolean }) => supabase.from('reminders').update({ done_at: v.done ? new Date().toISOString() : null }).eq('id', v.id))

export type HabitInput = Pick<Habit, 'title' | 'kind' | 'unit' | 'source' | 'cue' | 'weekdays' | 'levels' | 'step' | 'max_target' | 'start_date'>
export const useAddHabit = () => useWrite([LIST_KEY], (v: HabitInput & { position: number }) => supabase.from('habits').insert(v))
export const useUpdateHabit = () => useWrite([LIST_KEY], (v: { id: string; patch: Partial<Habit> }) => supabase.from('habits').update(v.patch).eq('id', v.id))
export const useArchiveHabit = () => useWrite([LIST_KEY], (id: string) => supabase.from('habits').update({ archived_at: new Date().toISOString() }).eq('id', id))

// Değer 0 ise o günün log satırı silinir.
export const useSetLog = () =>
  useWrite([LOGS_KEY], (v: { habit_id: string; date: string; value: number }) =>
    v.value > 0
      ? supabase.from('habit_logs').upsert(v, { onConflict: 'habit_id,date' })
      : supabase.from('habit_logs').delete().eq('habit_id', v.habit_id).eq('date', v.date),
  )
