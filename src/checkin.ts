// Sabah soruları, yatış ve kalkış kuralları (saf mantık; çalışma zamanı importu yok, node ile doğrudan test edilir).
// Eşikler kanıtlanmış sınırlar değil, temkinli varsayımlardır (docs/literatur/SISTEM.md).
import type { SleepLog } from './sleep'

export type Soreness = 1 | 2 | 3 | 4 | 5
export type Checkin = {
  id: string; date: string; soreness: Soreness | null; sharp: boolean
  sleep_quality: number | null; energy: number | null; stress: number | null; mood: number | null
}

// Sabah soruları. Ekranda hepsinde 5 en iyisidir; soreness ve stress sütunları adları gibi saklanır (yüksek = kötü), burada çevrilir.
export type SoruKey = 'sleep_quality' | 'soreness' | 'energy' | 'stress' | 'mood'
export const SORULAR: { key: SoruKey; ad: string; kisa: string; secenek: [string, string, string, string, string]; ters?: true }[] = [
  { key: 'sleep_quality', ad: 'Uyku kalitem nasıldı?', kisa: 'Uyku', secenek: ['çok kötü', 'kötü', 'orta', 'iyi', 'çok iyi'] },
  { key: 'soreness', ad: 'Kas ağrım ve bacaklarım nasıl?', kisa: 'Kaslar', ters: true, secenek: ['çok ağrılı', 'ağrılı, tutuk', 'merdivende belli', 'hafif', 'dinlenmiş'] },
  { key: 'energy', ad: 'Yorgunluk düzeyim ne?', kisa: 'Dinçlik', secenek: ['çok yorgun', 'yorgun', 'orta', 'dinç', 'çok dinç'] },
  { key: 'stress', ad: 'Genel stres düzeyim ne?', kisa: 'Rahatlık', ters: true, secenek: ['çok stresli', 'stresli', 'orta', 'rahat', 'çok rahat'] },
  { key: 'mood', ad: 'Ruh halim ve antrenman isteğim nasıl?', kisa: 'Ruh hali ve istek', secenek: ['çok düşük', 'düşük', 'orta', 'iyi', 'çok iyi'] },
]
const TERS = new Set<SoruKey>(SORULAR.filter((s) => s.ters).map((s) => s.key))
export const cevir = (key: SoruKey, v: number) => (TERS.has(key) ? 6 - v : v) // ekran puanı <-> sütun değeri
export const puan = (c: Checkin, key: SoruKey): number | null => (c[key] == null ? null : cevir(key, c[key]))
export const yanitli = (c: Checkin | null | undefined): c is Checkin => c != null && SORULAR.every((s) => c[s.key] != null)

// Kişinin normali: son 7 günden önceki 3 haftanın ortalaması. Son 7 gün buna karışmaz ki sapma kendi kendini örtmesin.
export const NORMAL_GUN = 28
export const NORMAL_EN_AZ = 14
const SON_EN_AZ = 4
const ort = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
export type Normal = { normal: number; son: number | null; durum: 'altında' | 'normalinde' | 'üstünde' | null }

// rows: son 28 günün kayıtları. Yeterli sabah yoksa null.
export function normalHesapla(rows: Checkin[], today: string, key: SoruKey): Normal | null {
  const once: number[] = []
  const son: number[] = []
  for (const c of rows) {
    if (!yanitli(c)) continue
    const fark = Math.round((Date.parse(today) - Date.parse(c.date)) / 86_400_000)
    if (fark >= 0 && fark < 7) son.push(puan(c, key)!)
    else if (fark >= 7 && fark < NORMAL_GUN) once.push(puan(c, key)!)
  }
  if (once.length < NORMAL_EN_AZ) return null
  const normal = ort(once)
  if (son.length < SON_EN_AZ) return { normal, son: null, durum: null }
  // Yedi günlük ortalamanın olağan oynaması günlük sapmanın ~0,75'i kadardır (2 standart hata); yarım puandan küçük fark sayılmaz.
  const sapma = Math.sqrt(once.reduce((a, x) => a + (x - normal) ** 2, 0) / (once.length - 1))
  const d = ort(son) - normal
  const esik = Math.max(0.5, 0.75 * sapma)
  return { normal, son: ort(son), durum: d <= -esik ? 'altında' : d >= esik ? 'üstünde' : 'normalinde' }
}

// Sabah ekranının kendiliğinden geldiği saatler: 05:00'ten önce hâlâ önceki gecedir, 15:00'ten sonra sabah sayılmaz.
export const sabahMi = (h: number) => h >= 5 && h < 15

// Yalnızca koşu önerisini etkiler. Kademe eşikleri kanıtlanmış sınır değil, temkinli varsayımdır.
// normal: kas puanının kişisel normali (5 = dinlenmiş). Orta kademe zaten normaliyse koşuyu kısıtlamaz.
export function runAdvice(c: Pick<Checkin, 'soreness' | 'sharp'> | null, normal: number | null = null): 'normal' | 'easy' | 'easyOrRest' | 'rest' | 'stop' {
  if (c?.sharp) return 'stop'
  if (c?.soreness === 5) return 'rest'
  if (c?.soreness === 4) return 'easyOrRest'
  return c?.soreness === 3 && (normal == null || normal - 3 >= 0.5) ? 'easy' : 'normal'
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
