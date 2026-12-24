// Kas yorgunluğu, yatış ve kalkış kuralları (saf mantık; çalışma zamanı importu yok, node ile doğrudan test edilir).
// Eşikler kanıtlanmış sınırlar değil, temkinli varsayımlardır (docs/literatur/SISTEM.md).
import type { SleepLog } from './sleep'

export type Soreness = 1 | 2 | 3 | 4 | 5
export type Checkin = { id: string; date: string; soreness: Soreness | null; sharp: boolean }

export const SORENESS: { level: Soreness; label: string; hint: string }[] = [
  { level: 1, label: 'Dinlenmiş', hint: 'ağrı yok, bacaklar hafif' },
  { level: 2, label: 'Hafif', hint: 'kolay gün sonrası, dokununca belli' },
  { level: 3, label: 'Orta', hint: 'normal gym ya da tempo sonrası, merdivende belli' },
  { level: 4, label: 'Ağır', hint: 'uzun antrenman sonrası, hareketler tutuk' },
  { level: 5, label: 'Çok ağır', hint: 'yarış ya da ağır gym sonrası, merdiven inmek zor' },
]

// Yalnızca koşu önerisini etkiler. Kademe eşikleri kanıtlanmış sınır değil, temkinli varsayımdır.
export function runAdvice(c: Pick<Checkin, 'soreness' | 'sharp'> | null): 'normal' | 'easy' | 'easyOrRest' | 'rest' | 'stop' {
  if (c?.sharp) return 'stop'
  if (c?.soreness === 5) return 'rest'
  if (c?.soreness === 4) return 'easyOrRest'
  return c?.soreness === 3 ? 'easy' : 'normal'
}

export function medianOf(values: number[]): number | null {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// Yatış hedefi (gün içi dakika): ortanca kalkıştan 8 saat önce; ortanca yatıştan en çok 30 dk erken, geç değil.
// Saatler gece yarısını aşar: 18:00 tabanına kaydırılır (src/sleep.ts ile aynı mantık).
const shifted = (t: string) => {
  const [h, m] = t.split(':')
  return (Number(h) * 60 + Number(m) - 18 * 60 + 1440) % 1440
}

export function bedTarget(logs: Pick<SleepLog, 'bed_time' | 'wake_time'>[]): number | null {
  if (logs.length < 3) return null
  const bed = medianOf(logs.map((l) => shifted(l.bed_time)))!
  const wake = medianOf(logs.map((l) => shifted(l.wake_time)))!
  const t = Math.min(bed, Math.max(wake - 8 * 60, bed - 30))
  return (Math.round(t / 5) * 5 + 18 * 60 + 1440) % 1440
}

// Son gecelerin ortanca yatışı (gün içi dakika); kayıt yoksa null.
export function usualBed(logs: Pick<SleepLog, 'bed_time'>[]): number | null {
  const m = medianOf(logs.map((l) => shifted(l.bed_time)))
  return m == null ? null : (Math.round(m) + 18 * 60) % 1440
}

// Kademeli kalkış planı (gün içi dakika). start: ilk hedef günü.
export type WakePlan = { from: number; to: number; start: string }
export const SLEEP_NEED = 450 // yatış = kalkış − 7,5 saat

export function parseWakePlan(raw: string | null): WakePlan | null {
  try {
    const p = JSON.parse(raw ?? 'null')
    const ok = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1440
    return p && ok(p.from) && ok(p.to) && !Number.isNaN(Date.parse(p.start)) ? { from: p.from, to: p.to, start: p.start } : null
  } catch {
    return null
  }
}

// O günün kalkış hedefi: her gün 30 dk erken; gerçek kalkış geride kaldıysa ondan en çok 60 dk erken.
export function wakeGoal(p: WakePlan, date: string, lastWake: number | null): number {
  const n = Math.max(0, Math.round((Date.parse(date) - Date.parse(p.start)) / 86_400_000) + 1)
  return Math.max(p.to, p.from - 30 * n, lastWake == null ? 0 : lastWake - 60)
}

const HOUR = 3_600_000
// "Yatıyorum" anı 16 saat boyunca geçerlidir; bozuk ya da gelecekteki değer yok sayılır.
export function validPending(now: Date, pending: string | null): Date | null {
  const at = new Date(pending ?? '')
  const age = now.getTime() - at.getTime()
  return age >= 0 && age <= 16 * HOUR ? at : null
}

// Uyku kartındaki tek dokunuşluk düğme (saatler yerel).
export function sleepButton({ now, pending, hasLogToday }: { now: Date; pending: string | null; hasLogToday: boolean }): 'bed' | 'wake' | 'both' | 'pending' | null {
  const at = validPending(now, pending)
  if (at) return hasLogToday || now.getTime() - at.getTime() < 2 * HOUR ? 'pending' : 'wake'
  const h = now.getHours()
  if (h >= 20 || h < 5) return 'bed'
  if (h < 9 && !hasLogToday) return 'both' // sabaha karşı: geç yatan da erken kalkan da olabilir
  return h < 15 && !hasLogToday ? 'wake' : null
}
