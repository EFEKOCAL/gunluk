// Hedefler (alışkanlıklar) için saf mantık: React ve veritabanı yok. Tablolar: supabase/migrations_manual/2026-12-13-hedefler.sql
import { addDays, isoWeekday } from './date'

export type Level = { from: string; target: number }

export type Habit = {
  id: string
  title: string
  kind: 'check' | 'amount'
  unit: string | null
  source: 'manual' | 'focus' | 'reading'
  cue: string | null
  weekdays: number[] // 1 = Pazartesi … 7 = Pazar
  levels: Level[]
  step: number | null
  max_target: number | null
  start_date: string
  suggest_after: string | null
  archived_at: string | null
  position: number
  created_at: string | null
}

export type HabitLog = { habit_id: string; date: string; value: number }

export type Reminder = { id: string; date: string; text: string; done_at: string | null; created_at: string | null }

// Otomatik kaynaklar: o günün Odak net dakikası ve okunan sayfa sayısı.
export type Auto = { focusMin: (date: string) => number; pages: (date: string) => number }

export const WINDOW_DAYS = 14
const MIN_SCHEDULED = 4
const UP_RATIO = 0.8
const DOWN_RATIO = 0.5

// Kayan nokta artığı olmasın (0,1 + 0,2 gibi).
const r3 = (v: number) => Math.round(v * 1000) / 1000

const byFrom = (h: Habit) => [...h.levels].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))

// O güne kadarki son kaydın hedefi; hiçbiri o güne ulaşmadıysa ilk kaydın hedefi. 'check' için 1.
export function targetAt(h: Habit, date: string): number {
  if (h.kind === 'check') return 1
  const lv = byFrom(h)
  if (lv.length === 0) return 1
  let t = lv[0].target
  for (const l of lv) if (l.from <= date) t = l.target
  return t
}

export const scheduledOn = (h: Habit, date: string): boolean => date >= h.start_date && h.weekdays.includes(isoWeekday(date))

export function valueOn(h: Habit, date: string, logs: HabitLog[], auto: Auto): number {
  if (h.source === 'focus') return auto.focusMin(date)
  if (h.source === 'reading') return auto.pages(date)
  return logs.find((l) => l.habit_id === h.id && l.date === date)?.value ?? 0
}

export const progress = (value: number, target: number) => (target > 0 ? Math.min(1, value / target) : 0)
export const isDone = (value: number, target: number) => value >= target

export const unitOf = (h: Habit): string => (h.source === 'focus' ? 'dk' : h.source === 'reading' ? 'sayfa' : h.unit ?? '')

export type DayCell = { date: string; scheduled: boolean; done: boolean }
export type Consistency = { days: DayCell[]; done: number; scheduled: number }

// Son 14 günün (bugün hariç, eskiden yeniye) durumu. Özet yalnızca planlı günleri sayar. Seri sayacı bilerek yok.
export function consistency(h: Habit, today: string, valueFn: (date: string) => number): Consistency {
  const days: DayCell[] = []
  for (let i = WINDOW_DAYS; i >= 1; i--) {
    const date = addDays(today, -i)
    const scheduled = scheduledOn(h, date)
    days.push({ date, scheduled, done: scheduled && isDone(valueFn(date), targetAt(h, date)) })
  }
  const sch = days.filter((d) => d.scheduled)
  return { days, done: sch.filter((d) => d.done).length, scheduled: sch.length }
}

export type Suggestion = { type: 'up' | 'down'; from: number; to: number; done: number; scheduled: number }

// Kademeli artış / sağlamlaştırma önerisi. Yalnızca bugün seçiliyken çağrılır.
export function suggestion(h: Habit, today: string, valueFn: (date: string) => number): Suggestion | null {
  if (h.kind !== 'amount' || h.step == null) return null
  if (h.suggest_after && today < h.suggest_after) return null
  const lv = byFrom(h)
  const lastChange = lv.length ? lv[lv.length - 1].from : h.start_date
  const winStart = addDays(today, -WINDOW_DAYS)
  if (winStart < lastChange || winStart < h.start_date) return null // son değişiklikten bu yana 14 gün geçmedi

  const c = consistency(h, today, valueFn)
  if (c.scheduled < MIN_SCHEDULED) return null
  const ratio = c.done / c.scheduled
  const cur = targetAt(h, today)

  if (ratio >= UP_RATIO) {
    if (h.max_target != null && cur >= h.max_target) return null // tavanda: koruma
    const to = r3(h.max_target != null ? Math.min(cur + h.step, h.max_target) : cur + h.step)
    return to > cur ? { type: 'up', from: cur, to, done: c.done, scheduled: c.scheduled } : null
  }
  if (ratio < DOWN_RATIO) {
    const before = lv.length >= 2 ? lv[lv.length - 2].target : null
    const prev = before != null && before < cur ? before : cur - h.step
    const to = r3(Math.max(prev, h.step, 1))
    return to < cur ? { type: 'down', from: cur, to, done: c.done, scheduled: c.scheduled } : null
  }
  return null
}
