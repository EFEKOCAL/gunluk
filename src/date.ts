// Tarih yardımcıları: UTC kayması olmasın diye yerel bileşenlerden üretilir.
const pad = (n: number) => String(n).padStart(2, '0')

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const todayStr = () => toDateStr(new Date())

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, n: number): string {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return toDateStr(d)
}

export function addMonths(s: string, n: number): string {
  // Ay sonu taşmasın: 31 Mart − 1 ay = 28/29 Şubat
  const d = parseDate(s)
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  first.setDate(Math.min(d.getDate(), lastDay))
  return toDateStr(first)
}

export function formatDate(s: string, long = false): string {
  return parseDate(s).toLocaleDateString(
    'tr-TR',
    long ? { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' } : { day: 'numeric', month: 'short', year: 'numeric' },
  )
}

export const formatKg = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })

// ISO haftanın günü: 1 = Pazartesi … 7 = Pazar
export function isoWeekday(s: string): number {
  return parseDate(s).getDay() || 7
}

// Tarihin ait olduğu haftanın Pazartesi'si
export function weekStart(s: string): string {
  return addDays(s, 1 - isoWeekday(s))
}

// b − a, tam gün (yaz saati kaymasın diye yuvarlanır)
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000)
}

// Ölçümler arası gün. Kilo verirken bel ~1-1,5 kg'da ~1 cm değişir, mezura hatası ise 0,5-1 cm;
// haftalık ölçüm gürültüyü sinyal sanmaya yol açar, iki hafta daha anlamlıdır.
export const MEASURE_INTERVAL_DAYS = 14

// Sonraki ölçüm tarihi. Hiç ölçüm yoksa: bugün ölçüm günüyse bugün, değilse o haftagününün bir sonraki tarihi.
// Ölçüm varsa: son ölçüm + 14 gün (haftagünü kendiliğinden korunur).
export function nextMeasureDate(lastDate: string | null, weekday: number, today: string): string {
  if (lastDate) return addDays(lastDate, MEASURE_INTERVAL_DAYS)
  return addDays(today, (weekday - isoWeekday(today) + 7) % 7)
}
