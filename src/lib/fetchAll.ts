// Supabase tek istekte en çok 1000 satır döndürür. Sayfa sayfa çeker; boş sayfa gelince durur.
// Sıralama kararlı olmalı (benzersiz bir sütun, ör. id, en sona eklenmeli); yoksa sayfalar arasında satır kayabilir.
const PAGE = 1000

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

export async function fetchAllPages<T = Record<string, unknown>>(
  builderFactory: () => { range: (from: number, to: number) => Page<T> },
): Promise<{ data: T[]; error: { message: string } | null }> {
  const out: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await builderFactory().range(from, from + PAGE - 1)
    if (error) return { data: [], error }
    if (!data || data.length === 0) break
    out.push(...data)
  }
  return { data: out, error: null }
}
