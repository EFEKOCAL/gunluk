import { addDays, daysBetween, weekStart } from './date'
import { courseName, isBlock, localDate, netOf, type Session } from './study'

// Ders düzeyinde hafıza tahmini. Kalıcı (public/kalici/js/srs.js) ile aynı model:
// R(t) = (1 + t/(9·S))^-1 (FSRS unutma eğrisi; S = hatırlamanın %90'a düştüğü süre, gün).

export const TARGET_R = 0.85
export const MIN_DAY_MINUTES = 10 // bir günün "tekrar" sayılması için o derste toplam net dakika
const PASS_ACCURACY = 0.7

export const retention = (t: number, s: number) => 1 / (1 + Math.max(0, t) / (9 * s))
export const intervalFor = (s: number) => Math.max(1, Math.round(9 * s * (1 / TARGET_R - 1)))

// Ders, tek kavramdan geniştir: her oturum yeni konu ekler ve eskinin yalnızca bir kısmını tekrar eder.
// Bu yüzden Kalıcı'nın kavram kazancının yarısı kullanılır ve S, tekrar aralığı en fazla 14 gün olacak şekilde sınırlanır
// (dönem içindeki bir ders iki haftadan uzun aralıkla "taze" sayılmaz).
const MAX_S = 14 / (9 * (1 / TARGET_R - 1)) // ≈ 8,8 gün

// Tekrar sonrası yeni S. Başarılı: unutmaya yakınken yapılan tekrar daha çok artırır.
function nextS(s: number, r: number, ok: boolean) {
  if (!ok) return Math.max(0.4, s * 0.3)
  const f = 1 + (0.8 + 4 * (1 - r)) / 2
  return Math.min(MAX_S, Math.max(s + 1, s * f))
}

export type MemoryLabel = 'Taze' | 'Tekrar zamanı' | 'Soluyor' | 'Büyük ölçüde unutulmuş olabilir'
export function labelFor(r: number): MemoryLabel {
  if (r >= 0.85) return 'Taze'
  if (r >= 0.7) return 'Tekrar zamanı'
  if (r >= 0.5) return 'Soluyor'
  return 'Büyük ölçüde unutulmuş olabilir'
}

// Ders kaynakları tekrarları course_id'ye kısa ad yazar ('isletim-sistemleri'), Odak blokları dersin adını: aynı ders ikiye bölünmesin
// diye tekrarlarda ad kullanılır. Adı iki yerde farklı yazılan tek ders NYP'dir.
const ODAK_ADI: Record<string, string> = { 'nyp-java': 'Nesne Yönelimli Programlama' }
export const courseKey = (s: Pick<Session, 'source' | 'course_id' | 'course_title'>) =>
  (isBlock(s) ? s.course_id : ODAK_ADI[s.course_id ?? ''] ?? s.course_title ?? s.course_id) ?? s.course_title ?? 'Adsız'

type StudyDay = { date: string; ok: boolean }

export type CourseMemory = {
  key: string
  name: string
  s: number
  last: string // son çalışma günü
  r: number // bugünkü R (0-1)
  label: MemoryLabel
  next: string // R'nin 0,85'e düştüğü gün
  overdue: boolean // sonraki tekrar günü geçti
  daysSince: number
  days14: number
  days28: number
  avgInterval: number | null
  totalNetMin: number
  weekNetMin: number
  history: StudyDay[]
}

// Çalışma günleri üzerinden S'yi yürüt; her çalışma gününden sonraki durumu döndür.
function walk(days: StudyDay[]) {
  const states: { date: string; s: number }[] = []
  let s = 0
  let last = ''
  for (const d of days) {
    if (!last) s = d.ok ? 1.0 : 0.5
    else s = nextS(s, retention(daysBetween(last, d.date), s), d.ok)
    last = d.date
    states.push({ date: d.date, s })
  }
  return states
}

export function buildMemory(sessions: Session[], today: string): CourseMemory[] {
  const byCourse = new Map<string, Session[]>()
  for (const s of sessions) byCourse.set(courseKey(s), [...(byCourse.get(courseKey(s)) ?? []), s])
  const wk = weekStart(today)
  const out: CourseMemory[] = []

  byCourse.forEach((list, key) => {
    const perDay = new Map<string, { net: number; answers: number; correct: number }>()
    let total = 0
    let week = 0
    for (const s of list) {
      const d = localDate(s.started_at)
      const cur = perDay.get(d) ?? { net: 0, answers: 0, correct: 0 }
      cur.net += netOf(s)
      if (!isBlock(s)) { cur.answers += s.answers; cur.correct += s.correct }
      perDay.set(d, cur)
      total += netOf(s)
      if (d >= wk && d <= today) week += netOf(s)
    }
    const days: StudyDay[] = [...perDay.entries()]
      .filter(([d, v]) => v.net >= MIN_DAY_MINUTES && d <= today)
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([date, v]) => ({ date, ok: v.answers > 0 ? v.correct / v.answers >= PASS_ACCURACY : true }))

    const base = { key, name: courseName(list[0]), totalNetMin: total, weekNetMin: week }
    if (days.length === 0) return // henüz tekrar sayılacak gün yok
    const states = walk(days)
    const { s, date: last } = states[states.length - 1]
    const daysSince = daysBetween(last, today)
    const r = retention(daysSince, s)
    const next = addDays(last, intervalFor(s))
    const in28 = days.filter((d) => daysBetween(d.date, today) < 28)
    out.push({
      ...base, s, last, r, label: labelFor(r), next, overdue: next < today, daysSince,
      days14: days.filter((d) => daysBetween(d.date, today) < 14).length,
      days28: in28.length,
      avgInterval: in28.length >= 2 ? daysBetween(in28[0].date, in28[in28.length - 1].date) / (in28.length - 1) : null,
      history: days,
    })
  })
  return out.sort((a, b) => a.r - b.r)
}

// Son n günün R eğrisi (çalışma günlerinde 1'e çıkar; ilk çalışmadan önce nokta yok).
export function curve(m: CourseMemory, today: string, n = 60): { date: string; r: number | null }[] {
  const states = walk(m.history)
  const pts: { date: string; r: number | null }[] = []
  for (let i = n - 1; i >= 0; i--) {
    const date = addDays(today, -i)
    let st: { date: string; s: number } | null = null
    for (const x of states) if (x.date <= date) st = x
    pts.push({ date, r: st ? retention(daysBetween(st.date, date), st.s) : null })
  }
  return pts
}

export type ExamPlan = { dates: string[]; examR: number; daysLeft: number }

// Bugünden simülasyon: her tekrar R 0,85'e düştüğü gün (başarılı varsayılır); son tekrar sınavdan önceki 3 güne çekilir.
export function examPlan(m: CourseMemory, exam: string, today: string): ExamPlan | null {
  const daysLeft = daysBetween(today, exam)
  if (daysLeft <= 0) return null
  let s = m.s
  let last = m.last
  const dates: string[] = []
  const repeat = (d: string) => {
    s = nextS(s, retention(daysBetween(last, d), s), true)
    last = d
    dates.push(d)
  }
  for (let i = 0; i < 60; i++) {
    let d = addDays(last, intervalFor(s))
    if (d < today) d = today
    if (d >= exam) break
    repeat(d)
  }
  const winStart = addDays(exam, -3)
  if (!dates.some((d) => d >= winStart)) {
    const d = addDays(exam, -2) >= today ? addDays(exam, -2) : addDays(exam, -1)
    if (d > last || dates.length === 0) repeat(d)
    else dates.push(d)
  }
  return { dates, examR: retention(daysBetween(last, exam), s), daysLeft }
}

export type LostTime = { lost: number; total: number; distractions: number }

// Odak bloklarında kaybedilen süre: minutes − net_minutes (net yoksa 0).
export function lostTime(sessions: Session[], from: string, to: string): { all: LostTime; byCourse: Map<string, LostTime & { name: string }> } {
  const all: LostTime = { lost: 0, total: 0, distractions: 0 }
  const byCourse = new Map<string, LostTime & { name: string }>()
  for (const s of sessions) {
    if (!isBlock(s)) continue
    const d = localDate(s.started_at)
    if (d < from || d > to) continue
    const lost = s.net_minutes == null ? 0 : Math.max(0, s.minutes - s.net_minutes)
    const c = byCourse.get(courseKey(s)) ?? { name: courseName(s), lost: 0, total: 0, distractions: 0 }
    for (const t of [all, c]) { t.lost += lost; t.total += s.minutes; t.distractions += s.distractions }
    byCourse.set(courseKey(s), c)
  }
  return { all, byCourse }
}
