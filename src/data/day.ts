import { useQuery } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { addDays, parseDate } from '../date'
import { fetchAllPages } from '../lib/fetchAll'
import { SESSION_COLS, courseName, isBlock, netOf, toSession } from '../study'
import { ACTIVITY_COLUMNS, toActivity, type Activity } from '../strava'

export const DAY_KEY = ['day'] as const

export type DayData = {
  meals: { meal: number; kcal: number; protein: number; fiber: number | null }[]
  mealError: string
  activities: Activity[]
  sportError: string
  studies: { course: string; minutes: number; blocks: number }[] // Kendine Gel blokları, net dakika
  review: { count: number; answers: number; correct: number } | null // Kalıcı tekrarları
  readings: { id: string; book_id: string; title: string; page_to: number; prev: number; pages: number }[]
  studyError: string
  readingError: string
  hasMeasure: boolean // o gün ölçü girilmiş mi
  lastMeasure: string | null // bugüne dek en son ölçüm tarihi
  measureLoaded: boolean
}

type Joined = { id: string; book_id: string; page_to: number; books: { title: string; start_page: number } | { title: string; start_page: number }[] | null }

// Seçili günün kayıtları (yemek, spor, çalışma, ölçü durumu). Anahtara tarih girdiği için eski günün yanıtı yeni güne yazılamaz.
export function useDayData(d: string, today: string) {
  return useQuery({
    queryKey: [...DAY_KEY, d],
    // Kendine Gel iframe'inde girilen bloklar dışarıdan gelir: her açılışta arka planda yenilenir (önbellek anında gösterilir).
    staleTime: 0,
    queryFn: async (): Promise<DayData> => {
      const [m, lm, me, ac, ss, rl] = await Promise.all([
        supabase.from('measurements').select('id').eq('date', d).maybeSingle(),
        // "Son ölçüm": bugünden ileri tarihli kayıtlar sayılmaz
        supabase.from('measurements').select('date').lte('date', today).order('date', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('meal_entries').select('meal,kcal,protein,fiber').eq('date', d),
        // start_date_local yerel saattir: o günün [00:00, ertesi gün 00:00) aralığı
        supabase.from('activities').select(ACTIVITY_COLUMNS).gte('start_date_local', d).lt('start_date_local', addDays(d, 1)).order('start_date_local'),
        // started_at timestamptz: yerel günün [00:00, ertesi gün 00:00) aralığı
        supabase.from('study_sessions').select(SESSION_COLS).gte('started_at', parseDate(d).toISOString()).lt('started_at', parseDate(addDays(d, 1)).toISOString()),
        supabase.from('reading_logs').select('id,book_id,date,page_to,books(title,start_page)').eq('date', d),
      ])
      const rlRows = (rl.data ?? []) as unknown as Joined[]
      // O günkü kitapların önceki son kaydı: tek sorgu (book_id in …, date < d, yeniden eskiye); kitap başına ilk satır.
      const prevMap = new Map<string, number>()
      let prevError = ''
      if (rlRows.length > 0) {
        const p = await fetchAllPages<{ book_id: string; page_to: number | string }>(() =>
          supabase
            .from('reading_logs')
            .select('book_id,page_to')
            .in('book_id', [...new Set(rlRows.map((r) => r.book_id))])
            .lt('date', d)
            .order('date', { ascending: false })
            .order('id', { ascending: false }),
        )
        if (p.error) prevError = p.error.message
        for (const r of p.data) if (!prevMap.has(r.book_id)) prevMap.set(r.book_id, Number(r.page_to))
      }

      const byCourse = new Map<string, { course: string; minutes: number; blocks: number }>()
      const rv = { count: 0, answers: 0, correct: 0 }
      ;(ss.data ?? []).map(toSession).forEach((r) => {
        if (!isBlock(r)) {
          rv.count++
          rv.answers += r.answers
          rv.correct += r.correct
          return
        }
        const c = courseName(r)
        const cur = byCourse.get(c) ?? { course: c, minutes: 0, blocks: 0 }
        byCourse.set(c, { course: c, minutes: cur.minutes + netOf(r), blocks: cur.blocks + 1 })
      })
      const readErr = rl.error?.message ?? prevError

      return {
        meals: (me.data ?? []).map((r) => ({ meal: Number(r.meal), kcal: Number(r.kcal), protein: Number(r.protein), fiber: r.fiber == null ? null : Number(r.fiber) })),
        mealError: me.error ? 'Yemek yüklenemedi: ' + me.error.message : '',
        activities: (ac.data ?? []).map(toActivity),
        sportError: ac.error ? 'Spor yüklenemedi: ' + ac.error.message : '',
        studies: [...byCourse.values()],
        review: rv.count ? rv : null,
        readings: rlRows.map((r) => {
          const b = Array.isArray(r.books) ? r.books[0] : r.books
          const to = Number(r.page_to)
          const prev = prevMap.get(r.book_id) ?? Number(b?.start_page ?? 0)
          return { id: r.id, book_id: r.book_id, title: b?.title ?? 'Kitap', page_to: to, prev, pages: Math.max(0, to - prev) }
        }),
        studyError: ss.error ? 'Çalışma yüklenemedi: ' + ss.error.message : '',
        readingError: readErr ? 'Okuma yüklenemedi: ' + readErr : '',
        hasMeasure: Boolean(m.data),
        lastMeasure: lm.data?.date ?? null,
        measureLoaded: !m.error && !lm.error,
      }
    },
  })
}
