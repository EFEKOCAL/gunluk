import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../../supabase'
import { addDays, daysBetween, formatDate, parseDate, todayStr, weekStart } from '../../date'
import { fmt, parseNum, toInput } from '../../format'
import { BOOK_COLS, LOG_COLS, withDeltas, type Book, type BookStatus, type LogDelta, type ReadingLog } from '../../study'

const STATUS_LABEL: Record<BookStatus, string> = { okunuyor: 'Okunuyor', bitti: 'Bitti', birakildi: 'Bırakıldı' }

const tipStyle = { background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text)', padding: '.5rem .7rem', fontSize: '.85rem' }
const Tip = ({ children }: { children: ReactNode }) => <div style={tipStyle}>{children}</div>

const int = (s: string): number | null => {
  const n = parseNum(s)
  return n != null && Number.isInteger(n) ? n : null
}

// Son 14 günün sayfa/gün hızı: bu aralıktaki okunan sayfa ÷ gün. Kitabın ilk kaydı başlangıç noktası olduğundan
// ilk kayıttan bugüne geçen gün 14'ten azsa o kadar güne bölünür.
const PACE_DAYS = 14
function paceOf(logs: LogDelta[], today: string): number | null {
  if (logs.length === 0) return null
  const span = Math.min(PACE_DAYS, daysBetween(logs[0].date, today) + 1)
  const from = addDays(today, -(PACE_DAYS - 1))
  const pages = logs.filter((l) => l.date >= from && l.date <= today).reduce((s, l) => s + l.pages, 0)
  return pages / span
}

export default function Kitaplar() {
  const [books, setBooks] = useState<Book[] | null>(null)
  const [logs, setLogs] = useState<ReadingLog[]>([])
  const [error, setError] = useState('')
  const [date, setDate] = useState(todayStr())
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const reqId = useRef(0)

  const load = useCallback(async () => {
    const id = ++reqId.current
    const out: ReadingLog[] = []
    let logErr = ''
    for (let from = 0; ; from += 1000) {
      const r = await supabase.from('reading_logs').select(LOG_COLS).order('date', { ascending: true }).range(from, from + 999)
      if (r.error) { logErr = r.error.message; break }
      out.push(...(r.data ?? []).map((x) => ({ ...x, page_to: Number(x.page_to), minutes: x.minutes == null ? null : Number(x.minutes) })) as ReadingLog[])
      if (!r.data || r.data.length < 1000) break
    }
    const b = await supabase.from('books').select(BOOK_COLS).order('created_at', { ascending: false })
    if (reqId.current !== id) return
    const err = logErr || b.error?.message
    if (err) {
      setError('Yüklenemedi: ' + err)
      return
    }
    setError('')
    setBooks((b.data ?? []).map((x) => ({ ...x, total_pages: x.total_pages == null ? null : Number(x.total_pages), start_page: Number(x.start_page ?? 0) })) as Book[])
    setLogs(out)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const deltas = useMemo(() => withDeltas(logs, new Map((books ?? []).map((b) => [b.id, b.start_page]))), [logs, books])
  const logsOf = (bookId: string) => deltas.filter((l) => l.book_id === bookId).sort((a, b) => (a.date < b.date ? -1 : 1))

  // Son 8 haftanın haftalık sayfası. Günlük sayfa = aynı kitabın ardışık kayıtları arasındaki fark (withDeltas);
  // bir kitabın ilk kaydı için önceki sayfa kitabın başlangıç sayfasıdır (varsayılan 0).
  const weekly = useMemo(() => {
    const first = addDays(weekStart(todayStr()), -7 * 7)
    const m = new Map<string, number>()
    for (let w = first; w <= weekStart(todayStr()); w = addDays(w, 7)) m.set(w, 0)
    deltas.forEach((l) => {
      const k = weekStart(l.date)
      if (m.has(k)) m.set(k, (m.get(k) ?? 0) + l.pages)
    })
    return [...m.entries()].map(([w, v]) => ({ w, v }))
  }, [deltas])

  if (error && !books) {
    return (
      <section className="card">
        <p className="error">{error}</p>
        <button onClick={load}>Tekrar dene</button>
      </section>
    )
  }
  if (!books) return <p className="muted center">Yükleniyor…</p>

  const reading = books.filter((b) => b.status === 'okunuyor')
  const done = books.filter((b) => b.status === 'bitti')
  const dropped = books.filter((b) => b.status === 'birakildi')

  function formDone() {
    setEditingId(null)
    setAdding(false)
    load()
  }

  function listItem(b: Book) {
    if (editingId === b.id) return <li key={b.id}><BookForm book={b} onDone={formDone} onCancel={() => setEditingId(null)} /></li>
    const days = b.started_on && b.finished_on ? daysBetween(b.started_on, b.finished_on) : null
    return (
      <li key={b.id}>
        <span>
          <strong>{b.title}</strong>{b.author && ` · ${b.author}`}
          <small className="muted" style={{ display: 'block' }}>
            {[b.finished_on ? formatDate(b.finished_on) : '', days != null ? `${days.toLocaleString('tr-TR')} gün` : '', b.total_pages ? `${b.total_pages.toLocaleString('tr-TR')} sayfa` : ''].filter(Boolean).join(' · ')}
          </small>
        </span>
        <button className="small" onClick={() => { setEditingId(b.id); setAdding(false) }}>Düzenle</button>
      </li>
    )
  }

  return (
    <>
      {error && <p className="error">{error}</p>}
      <div className="datebar">
        <button onClick={() => setDate(addDays(date, -1))} aria-label="Önceki gün">‹</button>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button onClick={() => setDate(addDays(date, 1))} aria-label="Sonraki gün">›</button>
      </div>
      <p className="muted center">{formatDate(date, true)}</p>

      {reading.length === 0 && !adding && <section className="card"><p className="muted">Şu an okunan kitap yok.</p></section>}
      {reading.map((b) =>
        editingId === b.id ? (
          <section className="card" key={b.id}><BookForm book={b} onDone={formDone} onCancel={() => setEditingId(null)} /></section>
        ) : (
          <BookCard key={`${b.id}-${date}`} book={b} logs={logsOf(b.id)} date={date} onSaved={load} onEdit={() => { setEditingId(b.id); setAdding(false) }} />
        ),
      )}

      <section className="card">
        {adding ? <BookForm onDone={formDone} onCancel={() => setAdding(false)} /> : <button onClick={() => { setAdding(true); setEditingId(null) }}>+ Kitap ekle</button>}
      </section>

      {done.length > 0 && (
        <section className="card">
          <details>
            <summary>Bitenler ({done.length})</summary>
            <ul className="list">{done.map(listItem)}</ul>
          </details>
        </section>
      )}
      {dropped.length > 0 && (
        <section className="card">
          <details>
            <summary>Bırakılanlar ({dropped.length})</summary>
            <ul className="list">{dropped.map(listItem)}</ul>
          </details>
        </section>
      )}

      {logs.length > 0 && (
        <section className="card">
          <h2 style={{ fontSize: '1rem' }}>Haftalık okunan sayfa (son 8 hafta)</h2>
          <div className="chart">
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={weekly} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid vertical={false} stroke="var(--muted)" strokeOpacity={0.1} />
                <XAxis dataKey="w" tickFormatter={(w: string) => parseDate(w).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} stroke="var(--muted)" fontSize={12} />
                <YAxis allowDecimals={false} stroke="var(--muted)" fontSize={12} width={40} />
                <Tooltip
                  cursor={{ fill: 'var(--muted)', fillOpacity: 0.1 }}
                  content={({ active, payload }) => {
                    const p = payload?.[0]?.payload as { w: string; v: number } | undefined
                    if (!active || !p) return null
                    return <Tip><div style={{ marginBottom: 2 }}>{formatDate(p.w)} haftası</div><div>{fmt(p.v, 0)} sayfa</div></Tip>
                  }}
                />
                <Bar dataKey="v" fill="var(--chart-avg)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}
    </>
  )
}

function BookCard({ book, logs, date, onSaved, onEdit }: { book: Book; logs: LogDelta[]; date: string; onSaved: () => void; onEdit: () => void }) {
  const today = todayStr()
  const last = logs.length ? logs[logs.length - 1] : null
  const current = last?.page_to ?? book.start_page
  const total = book.total_pages
  const pct = total ? Math.min(100, (current / total) * 100) : null
  const atEnd = total != null && last != null && current >= total
  const pace = paceOf(logs, today)
  let eta = ''
  if (total && pace && pace > 0 && current < total) {
    const d = Math.ceil((total - current) / pace)
    eta = `~${d.toLocaleString('tr-TR')} gün · ${parseDate(addDays(today, d)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}`
  }
  const mine = logs.find((l) => l.date === date)
  const before = [...logs].reverse().find((l) => l.date < date) // seçili günden önceki son kayıt
  const prevPage = before?.page_to ?? book.start_page
  const [page, setPage] = useState(mine ? String(mine.page_to) : '')
  const [mins, setMins] = useState(mine?.minutes != null ? String(mine.minutes) : '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    const p = int(page)
    if (p == null || p < 0) return setErr('Sayfa 0 ya da daha büyük bir tam sayı olmalı.')
    if (total && p > total) return setErr(`Sayfa toplam sayfadan (${total}) büyük olamaz.`)
    const m = mins.trim() === '' ? null : int(mins)
    if (mins.trim() !== '' && (m == null || m < 0)) return setErr('Dakika 0 ya da daha büyük bir tam sayı olmalı.')
    if (p < prevPage && !confirm(`Önceki kayıt sayfa ${prevPage}. Girdiğin sayfa ${p}, daha küçük. Yine de kaydedilsin mi?`)) return
    setBusy(true)
    const { error } = await supabase.from('reading_logs').upsert({ book_id: book.id, date, page_to: p, minutes: m }, { onConflict: 'book_id,date' })
    setBusy(false)
    if (error) return setErr('Kaydedilemedi: ' + error.message)
    setErr('')
    onSaved()
  }

  async function finish() {
    const { error } = await supabase.from('books').update({ status: 'bitti', finished_on: today }).eq('id', book.id)
    if (error) return setErr('Güncellenemedi: ' + error.message)
    onSaved()
  }

  return (
    <section className="card">
      <div className="meal-head">
        <h2>{book.title}</h2>
        <button className="small" onClick={onEdit}>Düzenle</button>
      </div>
      {book.author && <p className="muted" style={{ margin: '-.4rem 0 .5rem' }}>{book.author}</p>}
      {pct != null ? (
        <>
          <div className="progress" role="progressbar" aria-label="İlerleme" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <div className="fill" style={{ width: `${pct}%` }} />
          </div>
          <p className="stat-line">{current.toLocaleString('tr-TR')} / {total!.toLocaleString('tr-TR')} sayfa · %{fmt(pct, 0)}</p>
        </>
      ) : (
        <p className="stat-line">Sayfa {current.toLocaleString('tr-TR')}</p>
      )}
      {pace != null && pace > 0 && (
        <p className="muted" style={{ margin: '.25rem 0 0' }}>
          <small>Son 14 gün: {fmt(pace, 1)} sayfa/gün{eta && ` · ${eta}`}</small>
        </p>
      )}
      {atEnd && (
        <p style={{ margin: '.5rem 0 0' }}>
          Son sayfaya ulaştın. <button className="small" onClick={finish}>Bitti olarak işaretle</button>
        </p>
      )}
      <form className="form" style={{ marginTop: '.75rem' }} onSubmit={save}>
        <div className="row2">
          <label>Bugün kaçıncı sayfadasın?
            <input inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value)} placeholder={String(prevPage)} />
          </label>
          <label>Dakika (isteğe bağlı)
            <input inputMode="numeric" value={mins} onChange={(e) => setMins(e.target.value)} />
          </label>
        </div>
        {err && <p className="error">{err}</p>}
        <button className="primary" disabled={busy || page.trim() === ''}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
      </form>
    </section>
  )
}

function BookForm({ book, onDone, onCancel }: { book?: Book; onDone: () => void; onCancel: () => void }) {
  const [title, setTitle] = useState(book?.title ?? '')
  const [author, setAuthor] = useState(book?.author ?? '')
  const [pages, setPages] = useState(toInput(book?.total_pages))
  const [startPage, setStartPage] = useState(String(book?.start_page ?? 0))
  const [started, setStarted] = useState(book ? book.started_on ?? '' : todayStr())
  const [status, setStatus] = useState<BookStatus>(book?.status ?? 'okunuyor')
  const [finished, setFinished] = useState(book?.finished_on ?? '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  function changeStatus(s: BookStatus) {
    setStatus(s)
    if (s === 'bitti' && !finished) setFinished(todayStr())
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setErr('Başlık gerekli.')
    const tp = pages.trim() === '' ? null : int(pages)
    if (pages.trim() !== '' && (tp == null || tp <= 0)) return setErr('Toplam sayfa pozitif bir tam sayı olmalı.')
    if (status === 'bitti' && finished && started && finished < started) return setErr('Bitiş tarihi başlangıç tarihinden önce olamaz.')
    const sp = int(startPage)
    if (sp == null || sp < 0) return setErr('Başladığın sayfa 0 ya da daha büyük bir tam sayı olmalı.')
    if (tp != null && sp > tp) return setErr('Başladığın sayfa toplam sayfadan büyük olamaz.')
    const row = {
      start_page: sp,
      title: title.trim(),
      author: author.trim() || null,
      total_pages: tp,
      started_on: started || null,
      status,
      finished_on: status === 'bitti' ? finished || null : null,
    }
    setBusy(true)
    const { error } = book ? await supabase.from('books').update(row).eq('id', book.id) : await supabase.from('books').insert(row)
    setBusy(false)
    if (error) return setErr('Kaydedilemedi: ' + error.message)
    onDone()
  }

  async function remove() {
    if (!book || !confirm(`"${book.title}" ve tüm okuma kayıtları silinsin mi?`)) return
    const { error } = await supabase.from('books').delete().eq('id', book.id)
    if (error) return setErr('Silinemedi: ' + error.message)
    onDone()
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>Başlık<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>Yazar<input value={author} onChange={(e) => setAuthor(e.target.value)} /></label>
      <div className="row2">
        <label>Toplam sayfa<input inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value)} /></label>
        <label>Başlangıç tarihi<input type="date" value={started} onChange={(e) => setStarted(e.target.value)} /></label>
      </div>
      <label>Başladığın sayfa (varsayılan 0; yarıdan devam ediyorsan o sayfa)<input inputMode="numeric" value={startPage} onChange={(e) => setStartPage(e.target.value)} /></label>
      {book && (
        <div className="row2">
          <label>Durum
            <select value={status} onChange={(e) => changeStatus(e.target.value as BookStatus)}>
              {(Object.keys(STATUS_LABEL) as BookStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          {status === 'bitti' && <label>Bitiş tarihi<input type="date" value={finished} onChange={(e) => setFinished(e.target.value)} /></label>}
        </div>
      )}
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button className="primary" disabled={busy}>{busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
        <button type="button" onClick={onCancel}>Vazgeç</button>
        {book && <button type="button" className="danger" onClick={remove}>Sil</button>}
      </div>
    </form>
  )
}
