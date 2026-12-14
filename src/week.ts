// Haftalık özet için saf hesaplar (React ve veritabanı yok). Hafta = Pazartesi–Pazar, tarihler 'YYYY-MM-DD'.
import { addDays } from './date'
import { fiberTotals } from './nutrition'
import { isDone, scheduledOn, targetAt, valueOn, type Auto, type Habit, type HabitLog } from './habits'
import { activityDate, type Activity } from './strava'
import { ALL_RUN_TYPES, type LoadDay } from './sport'
import { courseName, isBlock, localDate, netOf, type Session } from './study'

export const inWeek = (date: string, from: string) => date >= from && date <= addDays(from, 6)
const mean = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null)

// Kilo: haftalık ortalama ve tartı sayısı.
export function weightWeek(weights: { date: string; kg: number }[], from: string) {
  const w = weights.filter((x) => inWeek(x.date, from))
  return { avg: mean(w.map((x) => x.kg)), count: w.length }
}

export type MealRow = { date: string; kcal: number; protein: number; fiber: number | null }
export type IntakeDay = { date: string; kcal: number; incomplete: boolean }
export type WaterRow = { date: string; ml: number }

// Yemek: kaydı olan gün sayısı; ortalamalar yalnızca "eksik" işaretsiz kayıtlı günlerden. Protein hedefi için günlük toplam protein.
export function foodWeek(intake: IntakeDay[], meals: MealRow[], water: WaterRow[], from: string, proteinTarget: number | null) {
  const recorded = intake.filter((d) => inWeek(d.date, from) && d.kcal > 0)
  const ok = recorded.filter((d) => !d.incomplete)
  const okDates = new Set(ok.map((d) => d.date))
  const byDay = (date: string) => meals.filter((m) => m.date === date)
  const proteinDays = ok.filter((d) => byDay(d.date).reduce((s, m) => s + m.protein, 0) >= (proteinTarget ?? Infinity)).length
  const fibers = [...okDates].map((d) => fiberTotals(byDay(d)).total)
  const waterByDay = new Map<string, number>()
  for (const w of water) if (inWeek(w.date, from)) waterByDay.set(w.date, (waterByDay.get(w.date) ?? 0) + w.ml)
  return {
    recorded: recorded.length,
    ok: ok.length,
    avgKcal: mean(ok.map((d) => d.kcal)),
    proteinDays: proteinTarget != null ? proteinDays : null,
    avgFiber: mean(fibers),
    avgWater: mean([...waterByDay.values()]),
  }
}

// Spor: toplam süre (sn), aktivite sayısı, koşu km; hafta sonundaki (ya da bugünkü) kondisyon/yorgunluk/form.
export function sportWeek(acts: Activity[], load: LoadDay[], from: string, today: string) {
  const a = acts.filter((x) => inWeek(activityDate(x), from))
  const end = addDays(from, 6) < today ? addDays(from, 6) : today
  const ld = [...load].reverse().find((d) => d.d <= end) ?? null
  return {
    seconds: a.reduce((s, x) => s + (x.moving_time_s ?? 0), 0),
    count: a.length,
    runKm: a.filter((x) => ALL_RUN_TYPES.includes(x.sport_type)).reduce((s, x) => s + (x.distance_m ?? 0), 0) / 1000,
    ctl: ld?.ctl ?? null,
    atl: ld?.atl ?? null,
    form: ld?.form ?? null,
  }
}

// Çalışma: Odak blokları. Kaybedilen = zamanlayıcı süresi − net süre. Okunan sayfa dışarıdan (günlük toplam).
export function studyWeek(sessions: Session[], pages: (date: string) => number, from: string) {
  const b = sessions.filter((s) => isBlock(s) && inWeek(localDate(s.started_at), from))
  let pagesSum = 0
  for (let i = 0; i < 7; i++) pagesSum += pages(addDays(from, i))
  return {
    netMin: b.reduce((s, x) => s + netOf(x), 0),
    lostMin: b.reduce((s, x) => s + Math.max(0, x.minutes - netOf(x)), 0),
    blocks: b.length,
    courses: new Set(b.map(courseName)).size,
    pages: pagesSum,
  }
}

// Hedefler: bu haftanın planlı günleri (bugüne kadar) ve tamamlananlar.
export function habitWeek(habits: Habit[], logs: HabitLog[], auto: Auto, from: string, today: string) {
  const last = addDays(from, 6) < today ? addDays(from, 6) : today
  return habits.map((h) => {
    let planned = 0
    let done = 0
    for (let d = from; d <= last; d = addDays(d, 1)) {
      if (!scheduledOn(h, d)) continue
      planned++
      if (isDone(valueOn(h, d, logs, auto), targetAt(h, d))) done++
    }
    return { habit: h, planned, done }
  })
}
