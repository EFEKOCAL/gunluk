import { useQuery } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { fetchAllPages } from '../lib/fetchAll'
import { BOOK_COLS, LOG_COLS, SESSION_COLS, toBook, toSession, withDeltas, type Book, type ReadingLog, type Session } from '../study'
import { ACTIVITY_COLUMNS, toActivity, type Activity } from '../strava'
import { AUTO_KEY } from './habits'
import { useCoursePlans } from './coursePlans'
import { blocksFor, courseRows, nextCourse, studyTotals } from '../plan'

export function useAllSessions() {
  return useQuery({
    queryKey: ['study_sessions', 'durum'],
    staleTime: 0, // Kendine Gel dışarıdan blok ekler
    queryFn: async (): Promise<Session[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('study_sessions').select(SESSION_COLS).order('started_at', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Oturumlar yüklenemedi: ' + error.message)
      return data.map(toSession)
    },
  })
}

// Gün başına okunan sayfa ve şu an okunan kitap (en son kaydı olan). AUTO_KEY öneki: okuma kaydı girilince yenilenir.
export function useReading() {
  return useQuery({
    queryKey: [...AUTO_KEY, 'oneri'],
    staleTime: 0,
    queryFn: async (): Promise<{ pages: Map<string, number>; current: Book | null }> => {
      const [l, b] = await Promise.all([
        fetchAllPages<Record<string, unknown>>(() => supabase.from('reading_logs').select(LOG_COLS).order('date', { ascending: true }).order('id', { ascending: true })),
        fetchAllPages<Record<string, unknown>>(() => supabase.from('books').select(BOOK_COLS).order('id', { ascending: true })),
      ])
      const err = l.error ?? b.error
      if (err) throw new Error('Okuma yüklenemedi: ' + err.message)
      const books = b.data.map(toBook)
      const logs = l.data.map((r) => ({ ...(r as unknown as ReadingLog), page_to: Number(r.page_to) }))
      const pages = new Map<string, number>()
      const last = new Map<string, string>()
      for (const x of withDeltas(logs, new Map(books.map((k) => [k.id, k.start_page])))) {
        pages.set(x.date, (pages.get(x.date) ?? 0) + x.pages)
        if (x.date > (last.get(x.book_id) ?? '')) last.set(x.book_id, x.date)
      }
      const when = (k: Book) => last.get(k.id) ?? k.started_on ?? ''
      const current = books.filter((k) => k.status === 'okunuyor').sort((x, y) => when(y).localeCompare(when(x)))[0] ?? null
      return { pages, current }
    },
  })
}

export function useAllActivities() {
  return useQuery({
    queryKey: ['activities', 'oneri'],
    queryFn: async (): Promise<Activity[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('activities').select(ACTIVITY_COLUMNS).order('start_date_local', { ascending: false }).order('id', { ascending: false }),
      )
      if (error) throw new Error('Spor yüklenemedi: ' + error.message)
      return data.map(toActivity)
    },
  })
}

// Odak'ın (public/kendine-gel) bu cihazdaki ders listesi; yalnızca okunur.
export function focusCourses(): string[] {
  try {
    const c = JSON.parse(localStorage.getItem('kendinegel.v1') ?? 'null')?.prefs?.courses
    return Array.isArray(c) ? c.filter((x: unknown): x is string => typeof x === 'string' && x !== '') : []
  } catch {
    return []
  }
}

// Bu cihazda süren odak bloğu varsa dersinin adı ('' = ders seçilmemiş), yoksa null; yalnızca okunur.
export function activeBlock(): string | null {
  try {
    const d = JSON.parse(localStorage.getItem('kendinegel.v1') ?? 'null')
    if (!d?.active) return null
    const e = d.entries?.find((x: { id: string }) => x.id === d.active.id)
    return (e?.course === 'diger' ? e.courseOther : e?.course) || ''
  } catch {
    return null
  }
}

// Günlük ders hedefi (net dakika) sabittir ve tek yerdedir: Odak'ın hedefi (Çalışma geçmişi'nden değişir, varsayılan 2 saat).
export function studyGoal(): number {
  try {
    const g = Number(JSON.parse(localStorage.getItem('kendinegel.v1') ?? 'null')?.prefs?.goalMin)
    return g >= 15 && g <= 900 ? g : 120
  } catch {
    return 120
  }
}

// Bugünün ders hedefi: Ders satırı ve Pusula kartı aynı hesabı kullanır.
export function useStudyPlan(today: string) {
  const q = useAllSessions()
  const plans = useCoursePlans()
  const error = q.error ?? plans.error
  if (error || !q.data || !plans.data) return { data: null, error }
  const p = { goal: studyGoal(), done: studyTotals(q.data).get(today) ?? 0 }
  const exams = new Map([...plans.data].map(([k, v]) => [k, v.exam_date]))
  const rows = courseRows(q.data, exams, focusCourses(), today)
  const course = nextCourse(rows)
  const left = Math.max(0, p.goal - p.done)
  return { data: { p, course, goal: p.goal, left, blocks: blocksFor(left), hit: left < 5 }, error: null }
}

const MINS = [5, 10, 15, 20, 25, 30, 45, 60, 90] // Odak'ın (kendine-gel app.js) blok süreleri

// Sıradaki blok ve onu dolu formla açan adres: Gün'deki "Şimdi" ile Çalışma girişi aynı bloğu önerir.
export function nextBlock(s: NonNullable<ReturnType<typeof useStudyPlan>['data']>) {
  const len = s.p.done === 0 ? 10 : s.blocks.len
  const dk = [...MINS].reverse().find((m) => m <= len) ?? MINS[0]
  const recall = s.p.done === 0 && s.course?.last != null // günün ilk bloğu, daha önce çalışılmış ders
  const query = new URLSearchParams({ dk: String(dk), ...(s.course && { ders: s.course.name }), ...(recall && { hatirla: '1' }) })
  return { dk, recall, to: `/calisma/odak?${query}` }
}
