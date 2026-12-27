import { useState, type FormEvent } from 'react'
import { supabase } from '../../supabase'
import { todayStr } from '../../date'
import { parseNum, toInput } from '../../format'
import { STATUS_LABEL, coverUrl, statusPatch, type Book, type BookStatus } from '../../study'
import { Cover, HeartButton, StarInput } from './bookui'

export const int = (s: string): number | null => {
  const n = parseNum(s)
  return n != null && Number.isInteger(n) ? n : null
}

type Hit = { key?: string; title?: string; author_name?: string[]; cover_i?: number; isbn?: string[]; number_of_pages_median?: number; first_publish_year?: number }
type Pick = { cover_url: string | null; isbn: string | null; pages: number | null }

// Open Library araması: sonuçlar küçük kapak ızgarası, seçilince kapak/ISBN/sayfa sayısı döner.
function CoverSearch({ title, author, onPick }: { title: string; author: string; onPick: (p: Pick) => void }) {
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function search() {
    if (!title.trim()) return setErr('Önce başlığı yaz.')
    setBusy(true)
    setErr('')
    try {
      const q = new URLSearchParams({ title: title.trim(), limit: '6', fields: 'key,title,author_name,cover_i,isbn,number_of_pages_median,first_publish_year' })
      if (author.trim()) q.set('author', author.trim())
      const r = await fetch('https://openlibrary.org/search.json?' + q.toString())
      if (!r.ok) throw new Error('HTTP ' + r.status)
      const j = (await r.json()) as { docs?: Hit[] }
      setHits(j.docs ?? [])
    } catch (e) {
      setErr('Aranamadı: ' + (e instanceof Error ? e.message : String(e)))
    }
    setBusy(false)
  }

  return (
    <div>
      <button type="button" className="small" disabled={busy} onClick={search}>{busy ? 'Aranıyor…' : 'Kapak bul'}</button>
      {err && <p className="error">{err}</p>}
      {hits && hits.length === 0 && <p className="muted">Sonuç yok.</p>}
      {hits && hits.length > 0 && (
        <div className="hits">
          {hits.map((h, i) => (
            <button
              type="button"
              className="hit"
              key={h.key ?? i}
              onClick={() => {
                onPick({ cover_url: h.cover_i ? coverUrl(h.cover_i) : null, isbn: h.isbn?.[0] ?? null, pages: h.number_of_pages_median ?? null })
                setHits(null)
              }}
            >
              <Cover url={h.cover_i ? coverUrl(h.cover_i) : null} title={h.title ?? title} size="sm" />
              <small>{[h.title ?? title, h.author_name?.[0], h.first_publish_year].filter(Boolean).join(' · ')}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function BookForm({ book, defaultStatus = 'okunuyor', onDone, onCancel }: { book?: Book; defaultStatus?: BookStatus; onDone: (deleted?: boolean) => void; onCancel: () => void }) {
  const initStatus = book?.status ?? defaultStatus
  const [title, setTitle] = useState(book?.title ?? '')
  const [author, setAuthor] = useState(book?.author ?? '')
  const [pages, setPages] = useState(toInput(book?.total_pages))
  const [startPage, setStartPage] = useState(String(book?.start_page ?? 0))
  const [started, setStarted] = useState(book ? book.started_on ?? '' : initStatus === 'okunuyor' ? todayStr() : '')
  const [status, setStatus] = useState<BookStatus>(initStatus)
  const [finished, setFinished] = useState(book ? (book.finished_on ?? '') : (initStatus === 'bitti' ? todayStr() : ''))
  const [rating, setRating] = useState<number | null>(book?.rating ?? null)
  const [liked, setLiked] = useState(book?.liked ?? false)
  const [review, setReview] = useState(book?.review ?? '')
  const [cover, setCover] = useState<string | null>(book?.cover_url ?? null)
  const [isbn, setIsbn] = useState<string | null>(book?.isbn ?? null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  function changeStatus(s: BookStatus) {
    setStatus(s)
    if (s === 'okunuyor' && !started) setStarted(todayStr())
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
    const row: Record<string, unknown> = {
      title: title.trim(),
      author: author.trim() || null,
      total_pages: tp,
      start_page: sp,
      status,
      cover_url: cover,
      isbn,
      started_on: status === 'okunacak' ? null : started || null,
      finished_on: status === 'bitti' ? finished || null : null,
    }
    if (status === 'bitti') {
      row.rating = rating
      row.liked = liked
      row.review = review.trim() || null
    }
    setBusy(true)
    const { error } = book ? await supabase.from('books').update(row).eq('id', book.id) : await supabase.from('books').insert(row)
    setBusy(false)
    if (error) return setErr('Kaydedilemedi: ' + error.message)
    onDone()
  }

  async function remove() {
    if (!book || !confirm(`"${book.title}" ve tüm okuma kayıtları, notları silinsin mi?`)) return
    const { error } = await supabase.from('books').delete().eq('id', book.id)
    if (error) return setErr('Silinemedi: ' + error.message)
    onDone(true)
  }

  const statuses: BookStatus[] = book ? ['okunacak', 'okunuyor', 'bitti', 'birakildi'] : ['okunacak', 'okunuyor', 'bitti']

  return (
    <form className="form" onSubmit={submit}>
      <label>Başlık<input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>Yazar<input value={author} onChange={(e) => setAuthor(e.target.value)} /></label>
      <div className="coverrow">
        {cover && <Cover url={cover} title={title || 'Kitap'} size="sm" />}
        <div>
          <CoverSearch
            title={title}
            author={author}
            onPick={(p) => {
              if (p.cover_url) setCover(p.cover_url)
              if (p.isbn) setIsbn(p.isbn)
              if (!pages.trim() && p.pages) setPages(String(p.pages))
            }}
          />
          {cover && <button type="button" className="small" style={{ marginTop: '.5rem' }} onClick={() => setCover(null)}>Kapağı kaldır</button>}
        </div>
      </div>
      <label>Durum
        <select value={status} onChange={(e) => changeStatus(e.target.value as BookStatus)}>
          {statuses.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </label>
      <div className="row2">
        <label>Toplam sayfa<input inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value)} /></label>
        <label>Başladığın sayfa<input inputMode="numeric" value={startPage} onChange={(e) => setStartPage(e.target.value)} /></label>
      </div>
      <p className="muted" style={{ margin: '-.4rem 0 0' }}><small>Başladığın sayfa varsayılan 0; yarıdan devam ediyorsan o sayfa.</small></p>
      {status !== 'okunacak' && (
        <div className="row2">
          <label>Başlangıç tarihi<input type="date" value={started} onChange={(e) => setStarted(e.target.value)} /></label>
          {status === 'bitti' && <label>Bitiş tarihi<input type="date" value={finished} onChange={(e) => setFinished(e.target.value)} /></label>}
        </div>
      )}
      {status === 'bitti' && (
        <>
          <div className="ratingrow">
            <StarInput value={rating} onChange={setRating} />
            <HeartButton on={liked} onChange={setLiked} />
          </div>
          <label>Yorum<textarea rows={4} value={review} onChange={(e) => setReview(e.target.value)} /></label>
        </>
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

// Kitabı "bitti" yaparken kısa, isteğe bağlı istem: puan, beğeni, yorum. Atla = yalnızca bitti işaretlenir.
export function FinishPrompt({ book, onDone, onCancel }: { book: Book; onDone: () => void; onCancel: () => void }) {
  const [rating, setRating] = useState<number | null>(book.rating)
  const [liked, setLiked] = useState(book.liked)
  const [review, setReview] = useState(book.review ?? '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(skip: boolean) {
    const patch = statusPatch(book, 'bitti')
    if (!skip) Object.assign(patch, { rating, liked, review: review.trim() || null })
    setBusy(true)
    const { error } = await supabase.from('books').update(patch).eq('id', book.id)
    setBusy(false)
    if (error) return setErr('Güncellenemedi: ' + error.message)
    onDone()
  }

  return (
    <div className="addpanel">
      <strong>Nasıldı? <small className="muted">(isteğe bağlı)</small></strong>
      <div className="ratingrow">
        <StarInput value={rating} onChange={setRating} />
        <HeartButton on={liked} onChange={setLiked} />
      </div>
      <label>Yorum<textarea rows={3} value={review} onChange={(e) => setReview(e.target.value)} /></label>
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button className="primary" disabled={busy} onClick={() => save(false)}>Bitti, kaydet</button>
        <button disabled={busy} onClick={() => save(true)}>Atla</button>
        <button disabled={busy} onClick={onCancel}>Vazgeç</button>
      </div>
    </div>
  )
}
