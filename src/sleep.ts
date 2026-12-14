// Uyku için saf yardımcılar (React ve veritabanı yok). Tablo: supabase/migrations_manual/2026-12-14-uyku.sql
export const SLEEP_NOTE = 'Yetişkinler için önerilen 7–9 saat (AASM/SRS 2015). Düzenli saatler süre kadar önemli (Phillips 2017).'

export type SleepLog = { id: string; date: string; bed_time: string; wake_time: string; quality: number | null }

// 'HH:MM' ya da 'HH:MM:SS' → gün içi dakika (0–1439)
export function toMin(t: string): number {
  const [h, m] = t.split(':')
  return Number(h) * 60 + Number(m)
}

// Dakika → 'HH:MM' (gün dışına taşan değer 24 saate sarılır)
export function fmtClock(min: number): string {
  const r = ((Math.round(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`
}

// Yatıştan kalkışa süre (dk); gece yarısını geçen dahil. Aynı saat = 0.
export function sleepMinutes(bed: string, wake: string): number {
  return (toMin(wake) - toMin(bed) + 1440) % 1440
}

// Gece yarısı etrafında doğru ortalama için saatleri 18:00 tabanına kaydırır: 18:00 → 0, 23:40 → 340, 02:00 → 480.
const BASE = 18 * 60
const shift = (min: number) => (min - BASE + 1440) % 1440
const unshift = (v: number) => (v + BASE) % 1440

// Ortalama saat (gün içi dakika) ya da kayıt yoksa null.
export function meanClock(times: string[]): number | null {
  if (times.length === 0) return null
  const vs = times.map((t) => shift(toMin(t)))
  return unshift(vs.reduce((s, v) => s + v, 0) / vs.length)
}

// Düzenlilik: saatlerin standart sapması (dk, popülasyon). En az 2 kayıt gerekir.
export function clockSpread(times: string[]): number | null {
  if (times.length < 2) return null
  const vs = times.map((t) => shift(toMin(t)))
  const mean = vs.reduce((s, v) => s + v, 0) / vs.length
  return Math.sqrt(vs.reduce((s, v) => s + (v - mean) ** 2, 0) / vs.length)
}

export type SleepStats = {
  nights: number
  avgMin: number | null
  avgBed: number | null
  avgWake: number | null
  spread: number | null // yatış saatlerinin standart sapması (dk)
  avgQuality: number | null
}

export function sleepStats(logs: Pick<SleepLog, 'bed_time' | 'wake_time' | 'quality'>[]): SleepStats {
  const n = logs.length
  const qs = logs.filter((l) => l.quality != null).map((l) => l.quality as number)
  return {
    nights: n,
    avgMin: n ? logs.reduce((s, l) => s + sleepMinutes(l.bed_time, l.wake_time), 0) / n : null,
    avgBed: meanClock(logs.map((l) => l.bed_time)),
    avgWake: meanClock(logs.map((l) => l.wake_time)),
    spread: clockSpread(logs.map((l) => l.bed_time)),
    avgQuality: qs.length ? qs.reduce((s, v) => s + v, 0) / qs.length : null,
  }
}
