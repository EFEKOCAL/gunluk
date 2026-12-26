import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../supabase'
import { formatDate } from '../../date'
import { DAY_KEY } from '../../data/day'
import { AUTO_KEY } from '../../data/habits'
import { LOG_COLS, NOTE_COLS, STATUS_LABEL, statusPatch, toBook, withDeltas, type Book, type BookNote, type BookStatus, type ReadingLog } from '../../study'
import { BookForm, FinishPrompt, int } from './bookforms'
import { Cover, HeartButton, StarInput } from './bookui'

const BACK = '/calisma?sekme=kitaplar'

function ReviewBox({ initial, onSave }: { initial: string; onSave: (text: string) => Promise<void> }) {
  const [text, setText] = useState(initial)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <label>Yorum<textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <button
        className="primary"
        disabled={busy || text === initial}
        onClick={async () => {
          setBusy(true)
          await onSave(text)
          setBusy(false)
        }}
      >
        {busy ? 'Kaydediliyor…' : 'Yorumu kaydet'}
      </button>
    </>
  )
}

function NoteForm({ bookId, onAdded }: { bookId: string; onAdded: () => void }) {
  const [kind, setKind] = useState<'not' | 'alinti'>('not')
  const [page, setPage] = useState('')
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return setErr('Metin gerekli.')
    const p = page.trim() === '' ? null : int(page)
    if (page.trim() !== '' && (p == null || p < 0)) return setErr('Sayfa 0 ya da daha büyük bir tam sayı olmalı.')
    setBusy(true)
    const { error } = await supabase.from('book_notes').insert({ book_id: bookId, kind, page: p, text: text.trim() })
    setBusy(false)
    if (error) return setErr('Eklenemedi: ' + error.message)
    setErr('')
    setText('')
    setPage('')
    onAdded()
  }

  return (
    <form className="form" onSubmit={add}>
      <div className="row2">
        <label>Tür
          <select value={kind} onChange={(e) => setKind(e.target.value as 'not' | 'alinti')}>
            <option value="not">Not</option>
            <option value="alinti">Alıntı</option>
          </select>
        </label>
        <label>Sayfa (isteğe bağlı)<input inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value)} /></label>
      </div>
      <label>Metin<textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>
      {err && <p className="error">{err}</p>}
      <button className="primary" disabled={busy}>Ekle</button>
    </form>
  )
}

export default function BookDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [book, setBook] = useState<Book | null | undefined>(undefined) // undefined: yükleniyor, null: bulunamadı
  const [notes, setNotes] = useState<BookNote[]>([])
  const [logs, setLogs] = useState<ReadingLog[]>([])
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const reqId = useRef(0)
  const activeId = useRef(id)
  const saveReq = useRef(0)

  const load = useCallback(async () => {
    if (activeId.current !== id) return // eski kitaptan dönen çağrı yeni kitabı ezmesin
    const rid = ++reqId.current
    const [b, n, l] = await Promise.all([
      supabase.from('books').select('*').eq('id', id).maybeSingle(),
      supabase.from('book_notes').select(NOTE_COLS).eq('book_id', id).order('created_at', { ascending: false }),
      supabase.from('reading_logs').select(LOG_COLS).eq('book_id', id).order('date', { ascending: true }),
    ])
    if (reqId.current !== rid) return
    const err = b.error ?? n.error ?? l.error
    if (err) return setError('Yüklenemedi: ' + err.message)
    setError('')
    setBook(b.data ? toBook(b.data as Record<string, unknown>) : null)
    setNotes(((n.data ?? []) as unknown as BookNote[]).map((x) => ({ ...x, page: x.page == null ? null : Number(x.page) })))
    setLogs(((l.data ?? []) as unknown as ReadingLog[]).map((x) => ({ ...x, page_to: Number(x.page_to), minutes: x.minutes == null ? null : Number(x.minutes) })))
  }, [id])

  useEffect(() => {
    activeId.current = id
    setBook(undefined)
    setNotes([])
    setLogs([])
    setError('')
    setEditing(false)
    setFinishing(false)
    load()
  }, [id, load])

  const history = useMemo(
    () => (book ? withDeltas(logs, new Map([[book.id, book.start_page]])).sort((a, b) => (a.date < b.date ? 1 : -1)) : []),
    [logs, book],
  )

  async function patch(p: Record<string, unknown>) {
    if (!book) return
    const bookId = book.id
    const { error } = await supabase.from('books').update(p).eq('id', bookId)
    if (activeId.current !== bookId) return
    if (error) return setError('Kaydedilemedi: ' + error.message)
    return load()
  }

  // Puan/beğeni: iyimser yerel değer, son istek kazanır.
  async function saveFlag(p: { rating: number | null } | { liked: boolean }) {
    if (!book) return
    const bookId = book.id
    const n = ++saveReq.current
    setBook((b) => (b ? { ...b, ...p } : b))
    const { error } = await supabase.from('books').update(p).eq('id', bookId)
    if (activeId.current !== bookId || saveReq.current !== n) return
    await load()
    if (error) setError('Kaydedilemedi: ' + error.message)
  }

  async function removeNote(n: BookNote) {
    if (!confirm('Bu not silinsin mi?')) return
    const { error } = await supabase.from('book_notes').delete().eq('id', n.id)
    if (error) return setError('Silinemedi: ' + error.message)
    load()
  }

  async function removeLog(l: ReadingLog) {
    if (!confirm(`${formatDate(l.date)} okuma kaydı silinsin mi?`)) return
    const { error } = await supabase.from('reading_logs').delete().eq('id', l.id)
    if (error) return setError('Silinemedi: ' + error.message)
    qc.invalidateQueries({ queryKey: DAY_KEY }) // Gün özeti
    qc.invalidateQueries({ queryKey: AUTO_KEY })
    load()
  }

  function changeStatus(s: BookStatus) {
    if (!book || s === book.status) return
    if (s === 'bitti') setFinishing(true)
    else patch(statusPatch(book, s))
  }

  if (error && book === undefined) {
    return (
      <section className="card">
        <p className="error">{error}</p>
        <button onClick={load}>Tekrar dene</button>
      </section>
    )
  }
  if (book === undefined) return <p className="muted center">Yükleniyor…</p>
  if (book === null) {
    return (
      <section className="card">
        <p className="muted">Kitap bulunamadı.</p>
        <Link to={BACK}>← Kitaplar</Link>
      </section>
    )
  }

  return (
    <div className="genis">
      {error && <p className="error">{error}</p>}
      <div className="sutunlar kitap-izgara">
      <div>
      <section className="card">
        {editing ? (
          <BookForm book={book} onDone={(deleted) => { qc.invalidateQueries({ queryKey: AUTO_KEY }); if (deleted) navigate(BACK); else { setEditing(false); load() } }} onCancel={() => setEditing(false)} />
        ) : (
          <>
            <div className="bookhead">
              <Cover url={book.cover_url} title={book.title} size="lg" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 style={{ marginBottom: '.25rem' }}>{book.title}</h2>
                {book.author && <p className="muted" style={{ margin: 0 }}>{book.author}</p>}
                <p className="muted" style={{ margin: '.5rem 0 0' }}>
                  <small>
                    {[
                      STATUS_LABEL[book.status],
                      book.total_pages ? `${book.total_pages.toLocaleString('tr-TR')} sayfa` : '',
                      book.started_on ? `Başlangıç ${formatDate(book.started_on)}` : '',
                      book.finished_on ? `Bitiş ${formatDate(book.finished_on)}` : '',
                    ].filter(Boolean).join(' · ')}
                  </small>
                </p>
              </div>
            </div>
            <div className="actions" style={{ marginTop: '.75rem', alignItems: 'end' }}>
              <label>Durum
                <select value={book.status} onChange={(e) => changeStatus(e.target.value as BookStatus)}>
                  {(Object.keys(STATUS_LABEL) as BookStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </label>
              <button onClick={() => setEditing(true)}>Düzenle</button>
            </div>
            {finishing && <FinishPrompt book={book} onDone={() => { setFinishing(false); load() }} onCancel={() => setFinishing(false)} />}
          </>
        )}
      </section>

      <section className="card">
        <h2>Puan ve yorum</h2>
        <div className="ratingrow">
          <StarInput value={book.rating} onChange={(v) => saveFlag({ rating: v })} />
          <HeartButton on={book.liked} onChange={(v) => saveFlag({ liked: v })} />
        </div>
        <div className="form" style={{ marginTop: '.75rem' }}>
          <ReviewBox key={`${book.id}:${book.review ?? ''}`} initial={book.review ?? ''} onSave={(t) => patch({ review: t.trim() || null })} />
        </div>
      </section>

      </div>
      <section className="card">
        <h2>Notlar ve alıntılar</h2>
        <ul className="list">
          {notes.map((n) => (
            <li key={n.id}>
              <span>
                {n.kind === 'alinti' ? <q className="quote">{n.text}</q> : <span style={{ whiteSpace: 'pre-wrap' }}>{n.text}</span>}
                <small className="muted" style={{ display: 'block' }}>{[n.kind === 'alinti' ? 'Alıntı' : 'Not', n.page != null ? `s. ${n.page}` : ''].filter(Boolean).join(' · ')}</small>
              </span>
              <button className="small danger" onClick={() => removeNote(n)}>Sil</button>
            </li>
          ))}
          {notes.length === 0 && <li className="muted">Henüz not yok.</li>}
        </ul>
        <div style={{ marginTop: '.75rem' }}>
          <NoteForm key={book.id} bookId={book.id} onAdded={load} />
        </div>
      </section>

      <section className="card">
        <h2>Okuma geçmişi</h2>
        <ul className="list">
          {history.map((l) => (
            <li key={l.id}>
              <span>
                <strong>{formatDate(l.date)}</strong> · sayfa {l.page_to.toLocaleString('tr-TR')}
                <small className="muted" style={{ display: 'block' }}>
                  {[l.pages > 0 ? `+${l.pages.toLocaleString('tr-TR')} sayfa` : '', l.minutes != null ? `${l.minutes} dk` : ''].filter(Boolean).join(' · ')}
                </small>
              </span>
              <button className="small danger" onClick={() => removeLog(l)}>Sil</button>
            </li>
          ))}
          {history.length === 0 && <li className="muted">Okuma kaydı yok.</li>}
        </ul>
      </section>
      </div>
    </div>
  )
}
