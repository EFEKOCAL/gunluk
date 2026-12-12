import { parseDate, toDateStr } from '../date'

// ?tarih=YYYY-AA-GG gibi dışarıdan gelen tarihi doğrular; geçersizse undefined.
export function validDate(s: string | null | undefined): string | undefined {
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) && toDateStr(parseDate(s)) === s ? s : undefined
}
