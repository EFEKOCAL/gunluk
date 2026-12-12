import { supabase } from './supabase'
import { toDateStr } from './date'
import { fmt } from './format'

// Kalıcı uygulamasından gelen ders oturumu (Günlük yalnızca okur).
export type Session = {
  id: string
  course_id: string | null
  course_title: string | null
  map: string | null
  started_at: string
  minutes: number
  answers: number
  correct: number
}

export type BookStatus = 'okunuyor' | 'bitti' | 'birakildi'

export type Book = {
  id: string
  title: string
  author: string | null
  total_pages: number | null
  start_page: number
  status: BookStatus
  started_on: string | null
  finished_on: string | null
}

export type ReadingLog = { id: string; book_id: string; date: string; page_to: number; minutes: number | null }

export const SESSION_COLS = 'id,course_id,course_title,map,started_at,minutes,answers,correct'
export const BOOK_COLS = 'id,title,author,total_pages,start_page,status,started_on,finished_on'
export const LOG_COLS = 'id,book_id,date,page_to,minutes'

export const KALICI_URL = 'https://efekocal.github.io/kalici/'

export const courseName = (s: Pick<Session, 'course_title' | 'course_id'>) => s.course_title || s.course_id || 'Adsız ders'

// Zaman damgasının yerel takvim günü (UTC kayması olmasın).
export const localDate = (iso: string) => toDateStr(new Date(iso))

// 85 -> "1 sa 25 dk", 25 -> "25 dk"
export function fmtMin(m: number): string {
  const r = Math.round(m)
  if (r < 60) return `${r} dk`
  const h = Math.floor(r / 60)
  const mm = r % 60
  return mm ? `${h} sa ${mm} dk` : `${h} sa`
}

export const fmtAccuracy = (correct: number, answers: number) => `%${fmt((correct / answers) * 100, 0)}`

// Binlik sayfalarla tüm oturumlar (yeniden eskiye).
export async function fetchSessions(): Promise<Session[]> {
  const out: Session[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('study_sessions')
      .select(SESSION_COLS)
      .order('started_at', { ascending: false })
      .range(from, from + 999)
    if (error) throw new Error(error.message)
    const rows = (data ?? []).map((r) => ({ ...r, minutes: Number(r.minutes), answers: Number(r.answers), correct: Number(r.correct) })) as Session[]
    out.push(...rows)
    if (!data || data.length < 1000) break
  }
  return out
}

export type LogDelta = ReadingLog & { prev: number; pages: number }

// Her kayda "önceki sayfa" ve o günkü okunan sayfa eklenir: aynı kitabın ardışık kayıtları arasındaki page_to farkı.
// Bir kitabın ilk kaydında önceki sayfa kitabın başlangıç sayfasıdır (start_page, varsayılan 0).
// Sayfa önceki kayıttan küçükse (geri gidildi) o gün 0 sayfa sayılır.
export function withDeltas(logs: ReadingLog[], startPages: Map<string, number> = new Map()): LogDelta[] {
  const byBook = new Map<string, ReadingLog[]>()
  logs.forEach((l) => byBook.set(l.book_id, [...(byBook.get(l.book_id) ?? []), l]))
  const out: LogDelta[] = []
  byBook.forEach((list) => {
    list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    list.forEach((l, i) => {
      const prev = i === 0 ? startPages.get(l.book_id) ?? 0 : list[i - 1].page_to
      out.push({ ...l, prev, pages: Math.max(0, l.page_to - prev) })
    })
  })
  return out
}
