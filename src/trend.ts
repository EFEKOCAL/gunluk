import { parseDate } from './date'

// Trend hesabı: zaman duyarlı üstel düzeltme (saf fonksiyonlar, React yok).

// Düzeltme zaman sabiti (gün). 10 gün, Hacker's Diet'in günlük %10 katsayısına denk gelir.
const TAU = 10
// Bu kadar günden uzun boşlukta eski trend anlamsızdır: sıfırlanır, yeni segment başlar.
const GAP_DAYS = 14
// Haftalık hız için bakılan pencere (gün) ve en az gereken yayılım (gün) / nokta sayısı.
const RATE_WINDOW = 28
const RATE_MIN_SPAN = 7
const RATE_MIN_POINTS = 3

export type TrendPoint = { date: string; kg: number; trend: number; seg: number; t: number }

const DAY = 86400000

export function computeTrend(rows: { date: string; kg: number }[]): TrendPoint[] {
  const out: TrendPoint[] = []
  let trend = 0
  let seg = 0
  let prevT = 0
  rows.forEach((r, i) => {
    const t = parseDate(r.date).getTime()
    if (i === 0) {
      trend = r.kg
    } else {
      const dt = Math.round((t - prevT) / DAY)
      if (dt > GAP_DAYS) {
        trend = r.kg
        seg++
      } else {
        trend = trend + (1 - Math.exp(-dt / TAU)) * (r.kg - trend)
      }
    }
    prevT = t
    out.push({ date: r.date, kg: r.kg, trend, seg, t })
  })
  return out
}

// Ham tartılara en küçük kareler doğrusu; eğim kg/gün. Gün farkı tam gün alınır (yaz saati kaymasın).
// Trend değil ham tartı kullanılır: üstel trend gerçek kiloyu ~TAU gün geriden izler, hız değişince eğimi kaydırır.
// Nokta yoksa ya da hepsi aynı günse null.
export function slopePerDay(points: { t: number; kg: number }[]): number | null {
  const n = points.length
  if (n < 2) return null
  const xs = points.map((p) => Math.round((p.t - points[0].t) / DAY))
  const mx = xs.reduce((s, x) => s + x, 0) / n
  const my = points.reduce((s, p) => s + p.kg, 0) / n
  let num = 0
  let den = 0
  points.forEach((p, i) => {
    num += (xs[i] - mx) * (p.kg - my)
    den += (xs[i] - mx) ** 2
  })
  return den === 0 ? null : num / den
}

// Son segmentteki son 28 günün ham tartılarına doğrusal regresyon; kg/hafta. Yetersiz veride null.
export function weeklyRate(points: TrendPoint[]): number | null {
  if (!points.length) return null
  const last = points[points.length - 1]
  const pts = points.filter((p) => p.seg === last.seg && Math.round((last.t - p.t) / DAY) <= RATE_WINDOW)
  if (pts.length < RATE_MIN_POINTS) return null
  if (Math.round((last.t - pts[0].t) / DAY) < RATE_MIN_SPAN) return null
  const s = slopePerDay(pts)
  return s == null ? null : s * 7
}

// Verilen tarihteki ya da ondan önceki en yakın trend değeri; yoksa null.
export function trendAt(points: TrendPoint[], date: string): number | null {
  let v: number | null = null
  for (const p of points) {
    if (p.date > date) break
    v = p.trend
  }
  return v
}
