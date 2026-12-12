// Supabase tek istekte en çok 1000 satır döndürür. Sayfa sayfa çeker; kısa (PAGE'den az) sayfa gelince durur.
// Sıralama kararlı olmalı (benzersiz bir sütun, ör. id, en sona eklenmeli); yoksa sayfalar arasında satır kayabilir.
const PAGE = 1000
const MAX_PAGES = 100

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

export async function fetchAllPages<T = Record<string, unknown>>(
  builderFactory: () => { range: (from: number, to: number) => Page<T> },
): Promise<{ data: T[]; error: { message: string } | null }> {
  const out: T[] = []
  let from = 0
  for (let page = 0; ; page++) {
    if (page >= MAX_PAGES) return { data: [], error: { message: `Çok fazla kayıt (${MAX_PAGES * PAGE} üstü), tümü yüklenemedi.` } }
    const { data, error } = await builderFactory().range(from, from + PAGE - 1)
    if (error) return { data: [], error }
    if (!data || data.length === 0) break
    out.push(...data)
    from += data.length
    if (data.length < PAGE) break
  }
  return { data: out, error: null }
}
