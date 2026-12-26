import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../../supabase'
import { addDays, daysBetween, formatDate, parseDate, todayStr, weekStart } from '../../date'
import { fmt } from '../../format'
import { fetchAllPages } from '../../lib/fetchAll'
import Ipucu from '../../components/Ipucu'
import DateBar from '../../components/DateBar'
import { useSelectedDate } from '../../selectedDate'
import { DAY_KEY } from '../../data/day'
import { AUTO_KEY } from '../../data/habits'
import { BOOK_COLS, LOG_COLS, statusPatch, toBook, withDeltas, type Book, type BookStatus, type LogDelta, type ReadingLog } from '../../study'
import { BookForm, FinishPrompt, int } from './bookforms'
import { Cover, Stars } from './bookui'

const NO_LOGS: LogDelta[] = []

// Alt sekmeler (?alt=): yoksa Okuyorum.
const SUBTABS = [
  { key: '', label: 'Okuyorum', status: 'okunuyor' },
  { key: 'okunacak', label: 'Sırada', status: 'okunacak' },
  { key: 'arsiv', label: 'Arşiv', status: 'bitti' },
  { key: 'birakilan', label: 'Bırakılan', status: 'birakildi' },
] as const

// Son 14 günün sayfa/gün hızı: bu aralıktaki okunan sayfa ÷ gün. Bölen, ilk kayıt gününü de sayarak
// ilk kayıttan bugüne geçen gündür (en çok 14).
const PACE_DAYS = 14
function paceOf(logs: LogDelta[], today: string): number | null {
  if (logs.length === 0) return null
  const span = Math.min(PACE_DAYS, daysBetween(logs[0].date, today) + 1)
  const from = addDays(today, -(PACE_DAYS - 1))
  const pages = logs.filter((l) => l.date >= from && l.date <= today).reduce((s, l) => s + l.pages, 0)
  return pages / span
}

export default function Kitaplar() {
  const [params, setParams] = useSearchParams()
  const alt = SUBTABS.find((t) => t.key === (params.get('alt') ?? '')) ?? SUBTABS[0]
  const [books, setBooks] = useState<Book[] | null>(null)
  const [logs, setLogs] = useState<ReadingLog[]>([])
  const [error, setError] = useState('')
  const qc = useQueryClient()
  const { date } = useSelectedDate()
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [year, setYear] = useState('all')
  const [sort, setSort] = useState<'tarih' | 'puan' | 'baslik'>('tarih')
  const reqId = useRef(0)

  const load = useCallback(async () => {
    const id = ++reqId.current
    const [l, b] = await Promise.all([
      fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('reading_logs').select(LOG_COLS).order('date', { ascending: true }).order('id', { ascending: true }),
      ),
      supabase.from('books').select(BOOK_COLS).order('created_at', { ascending: false }),
    ])
    if (reqId.current !== id) return
    const err = l.error?.message || b.error?.message
    if (err) {
      setError('Yüklenemedi: ' + err)
      return
    }
    setError('')
    setBooks(((b.data ?? []) as unknown as Record<string, unknown>[]).map(toBook))
    setLogs(l.data.map((x) => ({ ...x, page_to: Number(x.page_to), minutes: x.minutes == null ? null : Number(x.minutes) })) as unknown as ReadingLog[])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const deltas = useMemo(() => withDeltas(logs, new Map((books ?? []).map((b) => [b.id, b.start_page]))), [logs, books])
  // Kitap başına kayıtlar (eskiden yeniye), bir kez gruplanır.
  const logMap = useMemo(() => {
    const m = new Map<string, LogDelta[]>()
    deltas.forEach((l) => m.set(l.book_id, [...(m.get(l.book_id) ?? []), l]))
    m.forEach((list) => list.sort((a, b) => (a.date < b.date ? -1 : 1)))
    return m
  }, [deltas])
  const logsOf = (bookId: string) => logMap.get(bookId) ?? NO_LOGS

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

  const done = useMemo(() => (books ?? []).filter((b) => b.status === 'bitti'), [books])
  const years = useMemo(() => {
    const m = new Map<string, number>()
    done.forEach((b) => b.finished_on && m.set(b.finished_on.slice(0, 4), (m.get(b.finished_on.slice(0, 4)) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1))
  }, [done])
  const shelf = useMemo(() => {
    const list = done.filter((b) => year === 'all' || b.finished_on?.startsWith(year))
    const byDate = (a: Book, b: Book) => (b.finished_on ?? '').localeCompare(a.finished_on ?? '')
    if (sort === 'puan') return list.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || byDate(a, b))
    if (sort === 'baslik') return list.sort((a, b) => a.title.localeCompare(b.title, 'tr'))
    return list.sort(byDate)
  }, [done, year, sort])

  if (error && !books) {
    return (
      <section className="card">
        <p className="error">{error}</p>
        <button onClick={load}>Tekrar dene</button>
      </section>
    )
  }
  if (!books) return <p className="muted center">Yükleniyor…</p>

  const inTab = books.filter((b) => b.status === alt.status)

  function formDone() {
    qc.invalidateQueries({ queryKey: AUTO_KEY }) // kitap düzenleme/silme okunan sayfayı değiştirebilir
    setEditingId(null)
    setAdding(false)
    load()
  }

  async function startReading(b: Book) {
    const { error } = await supabase.from('books').update(statusPatch(b, 'okunuyor')).eq('id', b.id)
    if (error) return setError('Güncellenemedi: ' + error.message)
    load()
  }

  function listItem(b: Book) {
    if (editingId === b.id) return <li key={b.id}><BookForm book={b} onDone={formDone} onCancel={() => setEditingId(null)} /></li>
    const days = b.started_on && b.finished_on ? daysBetween(b.started_on, b.finished_on) : null
    return (
      <li key={b.id}>
        <Link to={`/calisma/kitap/${b.id}`} className="booklink">
          <Cover url={b.cover_url} title={b.title} size="sm" />
          <span>
            <strong>{b.title}</strong>{b.author && ` · ${b.author}`}
            <small className="muted" style={{ display: 'block' }}>
              {[b.finished_on ? formatDate(b.finished_on) : '', days != null ? `${days.toLocaleString('tr-TR')} gün` : '', b.total_pages ? `${b.total_pages.toLocaleString('tr-TR')} sayfa` : ''].filter(Boolean).join(' · ')}
            </small>
          </span>
        </Link>
        <span className="actions">
          {b.status === 'okunacak' && <button className="small" onClick={() => startReading(b)}>Okumaya başla</button>}
          <button className="small" onClick={() => { setEditingId(b.id); setAdding(false) }}>Düzenle</button>
        </span>
      </li>
    )
  }

  return (
    <div className="genis">
      {error && <p className="error">{error}</p>}
      <div className="ranges kitap-sekme">
        {SUBTABS.map((t) => (
          <button key={t.key} className={t.key === alt.key ? 'active' : ''} onClick={() => setParams(t.key ? { sekme: 'kitaplar', alt: t.key } : { sekme: 'kitaplar' })}>
            {t.label}
          </button>
        ))}
      </div>

      {adding && (
        <section className="card tek">
          <BookForm defaultStatus={alt.status === 'birakildi' ? 'okunuyor' : (alt.status as BookStatus)} onDone={formDone} onCancel={() => setAdding(false)} />
        </section>
      )}

      {alt.key === '' && (
        <>
          <DateBar />
          <div className="sutunlar iki">
          <div>
          {inTab.length === 0 && <section className="card"><p className="muted">Şu an okunan kitap yok.</p></section>}
          {inTab.map((b) =>
            editingId === b.id ? (
              <section className="card" key={b.id}><BookForm book={b} onDone={formDone} onCancel={() => setEditingId(null)} /></section>
            ) : (
              <BookCard key={`${b.id}-${date}`} book={b} logs={logsOf(b.id)} date={date} onSaved={() => { qc.invalidateQueries({ queryKey: DAY_KEY }); qc.invalidateQueries({ queryKey: AUTO_KEY }); load() }} onEdit={() => { setEditingId(b.id); setAdding(false) }} />
            ),
          )}

          </div>
          <div>
          {logs.length > 0 && (
            <section className="card">
              <h2>Haftalık okunan sayfa</h2>
              <p className="aciklama" style={{ marginTop: '-.25rem' }}>son 8 hafta</p>
              <div className="chart">
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={weekly} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="w" tickFormatter={(w: string) => parseDate(w).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} />
                    <YAxis allowDecimals={false} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} width={40} />
                    <Tooltip
                      cursor={{ fill: 'var(--raised)' }}
                      content={({ active, payload }) => {
                        const p = payload?.[0]?.payload as { w: string; v: number } | undefined
                        if (!active || !p) return null
                        return <Ipucu baslik={`${formatDate(p.w)} haftası`}>{fmt(p.v, 0)} sayfa</Ipucu>
                      }}
                    />
                    <Bar dataKey="v" fill="var(--chart-avg)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
          </div>
          </div>
        </>
      )}

      {(alt.key === 'okunacak' || alt.key === 'birakilan') && (
        <section className="card">
          <ul className="list kitap-liste">
            {inTab.map(listItem)}
            {inTab.length === 0 && <li className="muted">{alt.key === 'okunacak' ? 'Okunacak kitap yok.' : 'Bırakılan kitap yok.'}</li>}
          </ul>
        </section>
      )}

      {alt.key === 'arsiv' && (
        <section className="card">
          {done.length === 0 ? (
            <p className="muted">Henüz biten kitap yok.</p>
          ) : (
            <>
              <div className="arsiv-suz">
              <div className="ranges wrap">
                <button className={year === 'all' ? 'active' : ''} onClick={() => setYear('all')}>Tümü · {done.length} kitap</button>
                {years.map(([y, n]) => (
                  <button key={y} className={year === y ? 'active' : ''} onClick={() => setYear(y)}>{y} · {n} kitap</button>
                ))}
              </div>
              <label style={{ marginBottom: '.75rem' }}>Sıralama
                <select value={sort} onChange={(e) => setSort(e.target.value as 'tarih' | 'puan' | 'baslik')}>
                  <option value="tarih">Bitiş tarihi</option>
                  <option value="puan">Puan</option>
                  <option value="baslik">Başlık</option>
                </select>
              </label>
              </div>
              <div className="shelf">
                {shelf.map((b) => (
                  <Link key={b.id} to={`/calisma/kitap/${b.id}`} className="shelfitem" title={b.title} aria-label={b.title}>
                    <Cover url={b.cover_url} title={b.title} />
                    <span className="shelfmeta">
                      <Stars value={b.rating} />
                      {b.liked && <span className="heart" role="img" aria-label="Beğenildi">♥</span>}
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </section>
      )}
      {!adding && <button className="kitap-ekle" onClick={() => { setAdding(true); setEditingId(null); window.scrollTo({ top: 0 }) }}>+ Kitap ekle</button>}
    </div>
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
  const [finishing, setFinishing] = useState(false)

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

  return (
    <section className="card">
      <div className="bookhead">
        <Cover url={book.cover_url} title={book.title} size="sm" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="meal-head">
            <h2 style={{ marginBottom: '.25rem' }}><Link to={`/calisma/kitap/${book.id}`} className="titlelink">{book.title}</Link></h2>
            <button className="small" onClick={onEdit}>Düzenle</button>
          </div>
          {book.author && <p className="muted" style={{ margin: 0 }}>{book.author}</p>}
        </div>
      </div>
      {pct != null ? (
        <>
          <div className="progress" role="progressbar" aria-label="İlerleme" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <div className="fill" style={{ width: `${pct}%` }} />
          </div>
          <p><span className="deger">{current.toLocaleString('tr-TR')}</span> <span className="muted">/ {total!.toLocaleString('tr-TR')} sayfa · %{fmt(pct, 0)}</span></p>
        </>
      ) : (
        <p className="stat-line">Sayfa {current.toLocaleString('tr-TR')}</p>
      )}
      {pace != null && pace > 0 && (
        <p className="muted" style={{ margin: '.25rem 0 0' }}>
          <small>Son 14 gün: {fmt(pace, 1)} sayfa/gün{eta && ` · ${eta}`}</small>
        </p>
      )}
      {atEnd && !finishing && (
        <p style={{ margin: '.5rem 0 0' }}>
          Son sayfaya ulaştın. <button className="small" onClick={() => setFinishing(true)}>Bitti olarak işaretle</button>
        </p>
      )}
      {finishing && <FinishPrompt book={book} onDone={onSaved} onCancel={() => setFinishing(false)} />}
      <form className="form" style={{ marginTop: '.75rem' }} onSubmit={save}>
        <div className="row2">
          <label>Kaçıncı sayfadasın?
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
