// Bugünün önerisi: kademeli artan ders ve kitap hedefi (saf mantık, React ve veritabanı yok).
// Koşudaki dönüş planı gibi saklanmaz, her seferinde geçmişten yeniden hesaplanır. Sayılar kanıtlanmış eşik değil, temkinli varsayımdır.
import { addDays, daysBetween } from './date'
import { courseName, isBlock, localDate, netOf, type Session } from './study'
import { courseKey } from './studyMemory'

export type RampRule = {
  minDay: number // bir günün çalışma günü sayılması için en az
  first: number // geçmiş yoksa başlangıç; yeniden başlarken de alt sınır
  step: number // hedef tutunca ertesi günün artışı
  cap: number
  round: number
}
export const STUDY_RULE: RampRule = { minDay: 10, first: 20, step: 15, cap: 240, round: 5 } // net dakika
export const READ_RULE: RampRule = { minDay: 1, first: 5, step: 2, cap: 40, round: 1 } // sayfa

export const HIT = 0.8 // hedefin bu kadarı yapılınca gün tutmuş sayılır
const RESTART_MISSED = 2 // üst üste bu kadar boş günden sonra baştan kurulur

export type Ramp = {
  goal: number // bugünün hedefi
  done: number // bugün yapılan
  next: number // bugün tutarsa yarının hedefi
  restarted: boolean // hedef yeniden başlama kuralından mı geldi
  base: number | null // yeniden başlarken son 3 çalışma gününün ortancası; geçmiş yoksa null
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function restart(before: number[], r: RampRule): { goal: number; base: number | null } {
  if (!before.length) return { goal: r.first, base: null }
  const base = median(before.slice(-3))
  return { goal: Math.min(r.cap, Math.max(r.first, Math.round(base / 2 / r.round) * r.round)), base }
}

// totals: gün -> toplam (net dakika ya da sayfa).
export function ramp(totals: Map<string, number>, today: string, r: RampRule): Ramp {
  const days = [...totals].filter(([d, v]) => d < today && v >= r.minDay).sort((a, b) => (a[0] < b[0] ? -1 : 1))
  const gapTooLong = (a: string, b: string) => daysBetween(a, b) - 1 >= RESTART_MISSED
  let goal = r.first
  days.forEach(([d, v], i) => {
    if (i === 0 || gapTooLong(days[i - 1][0], d)) goal = restart(days.slice(0, i).map((x) => x[1]), r).goal
    if (v >= goal * HIT) goal = Math.min(r.cap, goal + r.step)
  })
  let base: number | null = null
  const restarted = !days.length || gapTooLong(days[days.length - 1][0], today)
  if (restarted) ({ goal, base } = restart(days.map((x) => x[1]), r))
  return { goal, done: totals.get(today) ?? 0, next: Math.min(r.cap, goal + r.step), restarted, base }
}

// Her gün tutarsa önümüzdeki n günün hedefleri (bugün dahil).
export const preview = (p: Ramp, today: string, r: RampRule, n: number) =>
  Array.from({ length: n }, (_, i) => ({ date: addDays(today, i), goal: Math.min(r.cap, p.goal + i * r.step) }))

// Kalan süreyi bloklara böl: kısa hedefte ~25 dk, uzayınca en fazla 50 dk.
export function blocksFor(min: number): { n: number; len: number } {
  const n = min <= 60 ? Math.max(1, Math.round(min / 25)) : Math.ceil(min / 50)
  return { n, len: Math.max(5, Math.ceil(min / n / 5) * 5) }
}

export function studyTotals(sessions: Session[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const s of sessions) {
    if (!isBlock(s)) continue
    const d = localDate(s.started_at)
    m.set(d, (m.get(d) ?? 0) + netOf(s))
  }
  return m
}

export type CourseRow = { key: string; name: string; exam: string | null; daysLeft: number | null; last: string | null; netMin: number; recentMin: number }
const RECENT_DAYS = 21 // bugün dahil

// Dersler: Odak'taki ders listesi (boşsa blok açılmış dersler) + sınav tarihi girilmiş dersler.
export function courseRows(sessions: Session[], exams: Map<string, string | null>, names: string[], today: string): CourseRow[] {
  const seen = new Map<string, { name: string; last: string; netMin: number; recentMin: number }>()
  const from = addDays(today, 1 - RECENT_DAYS)
  for (const s of sessions) {
    if (!isBlock(s)) continue
    const d = localDate(s.started_at)
    const c = seen.get(courseKey(s)) ?? { name: courseName(s), last: d, netMin: 0, recentMin: 0 }
    const recent = d >= from && d <= today ? netOf(s) : 0
    seen.set(courseKey(s), { name: c.name, last: d > c.last ? d : c.last, netMin: c.netMin + netOf(s), recentMin: c.recentMin + recent })
  }
  const keys = new Set([...names, ...[...exams].filter(([, e]) => e).map(([k]) => k)])
  if (!names.length) seen.forEach((_, k) => keys.add(k))
  return [...keys]
    .map((key) => {
      const exam = exams.get(key) ?? null
      const s = seen.get(key)
      return { key, name: s?.name ?? key, exam, daysLeft: exam ? daysBetween(today, exam) : null, last: s?.last ?? null, netMin: s?.netMin ?? 0, recentMin: s?.recentMin ?? 0 }
    })
    .sort((a, b) => (a.exam ?? '9999').localeCompare(b.exam ?? '9999') || a.netMin - b.netMin)
}

// Sıradaki ders: sınavı yakın ve son 3 haftada az çalışılan öne geçer (ardışık sınavlarda diğerleri aç kalmasın).
// Sınavı yarın olan varsa yalnızca onlar; hiç tarihli ders yoksa en uzun süredir bakılmayan.
export function nextCourse(rows: CourseRow[]): CourseRow | null {
  const open = rows.filter((c) => c.daysLeft == null || c.daysLeft > 0)
  const tomorrow = open.filter((c) => c.daysLeft === 1)
  const dated = open.filter((c) => c.daysLeft != null)
  const pool = tomorrow.length ? tomorrow : dated.length ? dated : open
  const score = (c: CourseRow) => (c.daysLeft == null ? 0 : 1 / (c.daysLeft * (c.recentMin + 25)))
  return [...pool].sort((a, b) => score(b) - score(a) || (a.daysLeft ?? 0) - (b.daysLeft ?? 0) || (a.last ?? '').localeCompare(b.last ?? ''))[0] ?? null
}
