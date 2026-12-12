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
