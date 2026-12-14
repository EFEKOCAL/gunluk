// Sayı biçimleri (tr-TR) ve giriş ayrıştırma.
export const fmt = (n: number, digits = 1) =>
  n.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

// İşaret yuvarlanmış değere göre: −0,0 / +0,0 görünmesin. Eksi işareti gerçek eksi (−).
export function signed(n: number, digits = 1): string {
  const r = Math.round(n * 10 ** digits) / 10 ** digits
  return (r > 0 ? '+' : r < 0 ? '−' : '') + fmt(Math.abs(r), digits)
}

// Virgüllü ondalık kabul eder. Boşsa null, geçersizse NaN.
export function parseNum(s: string): number | null {
  const t = s.trim()
  return t === '' ? null : Number(t.replace(',', '.'))
}

// Düzenleme kutusuna yazılacak biçim: 88.5 -> "88,5"
export const toInput = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))

// Süre biçimi (tek tutarlı): 65 dk -> "1 sa 5 dk", 45 -> "45 dk", 120 -> "2 sa".
export function fmtMin(m: number): string {
  const r = Math.round(m)
  if (r < 60) return `${r} dk`
  const h = Math.floor(r / 60)
  const mm = r % 60
  return mm ? `${h} sa ${mm} dk` : `${h} sa`
}

// Saniyeden süre; yarım dakikanın altı "sn".
export const fmtDuration = (s: number) => (Math.round(s / 60) < 1 ? `${Math.round(s)} sn` : fmtMin(s / 60))

// Hedef/değer gösterimi: gereksiz sıfır yok, en çok 2 ondalık (10 -> "10", 2,5 -> "2,5").
export const fmtNum = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
