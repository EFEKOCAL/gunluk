import { supabase } from './supabase'
import { toDateStr, todayStr } from './date'
import { fmt } from './format'

// Kendine Gel (source 'kendine_gel', odak bloğu) ya da Kalıcı'dan (source 'kalici', tekrar oturumu) gelen kayıt (Günlük yalnızca okur).
export type Session = {
  id: string
  source: string
  course_id: string | null
  course_title: string | null
  map: string | null
  started_at: string
  minutes: number // zamanlayıcı süresi
  net_minutes: number | null // odak oranıyla düzeltilmiş süre; puanlanmamışsa null
  focus_share: number | null // 0-1
  distractions: number
  task: string | null
  answers: number
  correct: number
}

export const isBlock = (s: Pick<Session, 'source'>) => s.source === 'kendine_gel'
// Ders süresi: net dakika, yoksa zamanlayıcı süresi.
export const netOf = (s: Pick<Session, 'net_minutes' | 'minutes'>) => s.net_minutes ?? s.minutes

export type BookStatus = 'okunacak' | 'okunuyor' | 'bitti' | 'birakildi'

export const STATUS_LABEL: Record<BookStatus, string> = { okunacak: 'Okunacak', okunuyor: 'Okunuyor', bitti: 'Bitti', birakildi: 'Bırakıldı' }

export type Book = {
  id: string
  title: string
  author: string | null
  total_pages: number | null
  start_page: number
  status: BookStatus
  started_on: string | null
  finished_on: string | null
  rating: number | null // 0,5 - 5, yarım adım
  liked: boolean
  review: string | null
  cover_url: string | null
  isbn: string | null
}

export type BookNote = { id: string; book_id: string; kind: 'not' | 'alinti'; page: number | null; text: string; created_at: string }

export type ReadingLog = { id: string; book_id: string; date: string; page_to: number; minutes: number | null }

export const SESSION_COLS = 'id,source,course_id,course_title,map,started_at,minutes,net_minutes,focus_share,distractions,task,answers,correct'
export const BOOK_COLS = 'id,title,author,total_pages,start_page,status,started_on,finished_on,rating,liked,review,cover_url,isbn'
export const LOG_COLS = 'id,book_id,date,page_to,minutes'

export const KALICI_URL = import.meta.env.BASE_URL + 'kalici/index.html' // Kalıcı'nın Günlük içindeki kopyası (public/kalici)
export const KENDINE_GEL_URL = import.meta.env.BASE_URL + 'kendine-gel/index.html' // Kendine Gel'in kopyası (public/kendine-gel)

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

// Veritabanı satırı -> Session (sayısal alanlar Number, null korunur).
export function toSession(r: Record<string, unknown>): Session {
  const num = (v: unknown) => (v == null ? null : Number(v))
  return {
    ...(r as unknown as Session),
    minutes: Number(r.minutes),
    net_minutes: num(r.net_minutes),
    focus_share: num(r.focus_share),
    distractions: Number(r.distractions ?? 0),
    answers: Number(r.answers),
    correct: Number(r.correct),
  }
}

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
    const rows = (data ?? []).map(toSession)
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

export const NOTE_COLS = 'id,book_id,kind,page,text,created_at'

export const coverUrl = (coverId: number) => `https://covers.openlibrary.org/b/id/${coverId}-M.jpg?default=false`

// Veritabanı satırı -> Book (sayısal alanlar Number).
export function toBook(r: Record<string, unknown>): Book {
  const num = (v: unknown) => (v == null ? null : Number(v))
  return {
    ...(r as unknown as Book),
    total_pages: num(r.total_pages),
    start_page: Number(r.start_page ?? 0),
    rating: num(r.rating),
    liked: Boolean(r.liked),
  }
}

// Duruma geçerken alanlar tutarlı kalsın: okunacak tarihsiz, okunuyor başlangıçlı, bitti bitişli.
export function statusPatch(b: Pick<Book, 'started_on'>, status: BookStatus): Record<string, unknown> {
  const t = todayStr()
  if (status === 'okunacak') return { status, started_on: null, finished_on: null }
  if (status === 'okunuyor') return { status, started_on: b.started_on ?? t, finished_on: null }
  if (status === 'bitti') return { status, finished_on: t }
  return { status, finished_on: null }
}
