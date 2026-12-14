import { useState, type FormEvent } from 'react'
import { fmtMin } from '../format'
import { useDeleteSleep, useSaveSleep, useSleep } from '../data/sleep'
import { SLEEP_NOTE, sleepMinutes } from '../sleep'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

// Seçili günün sabahı uyanılan uyku (date = uyanılan gün).
export default function SleepCard({ date }: { date: string }) {
  const q = useSleep(date)
  const save = useSaveSleep()
  const del = useDeleteSleep()
  const [open, setOpen] = useState(false)
  const [bed, setBed] = useState('23:30')
  const [wake, setWake] = useState('07:00')
  const [quality, setQuality] = useState<number | null>(null)
  const [err, setErr] = useState('')

  const log = q.data ?? null
  const busy = save.isPending || del.isPending

  function edit() {
    if (log) { setBed(log.bed_time); setWake(log.wake_time); setQuality(log.quality) }
    setErr('')
    setOpen(true)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!bed || !wake) return setErr('Yatış ve kalkış saatini gir.')
    setErr('')
    save.mutate({ date, bed_time: bed, wake_time: wake, quality }, { onSuccess: () => setOpen(false), onError: (x) => setErr(msg(x)) })
  }

  return (
    <section className="card compact">
      <h2>Uyku</h2>
      {q.isPending ? (
        <p className="muted">Yükleniyor…</p>
      ) : q.isError ? (
        <>
          <p className="error">{msg(q.error)}</p>
          <button onClick={() => q.refetch()}>Tekrar dene</button>
        </>
      ) : log && !open ? (
        <div className="emptyrow">
          <p style={{ margin: 0 }}>
            {fmtMin(sleepMinutes(log.bed_time, log.wake_time))} · {log.bed_time} → {log.wake_time}
            {log.quality != null && ` · dinçlik ${log.quality}`}
          </p>
          <span>
            <button className="small" onClick={edit}>Düzenle</button>{' '}
            <button className="small" disabled={busy} onClick={() => del.mutate(date, { onError: (x) => setErr(msg(x)) })}>Sil</button>
          </span>
        </div>
      ) : open ? (
        <form onSubmit={submit}>
          <div className="emptyrow" style={{ justifyContent: 'flex-start' }}>
            <label>Yattığın saat<input type="time" value={bed} onChange={(e) => setBed(e.target.value)} required /></label>
            <label>Kalktığın saat<input type="time" value={wake} onChange={(e) => setWake(e.target.value)} required /></label>
          </div>
          <p className="muted" style={{ margin: '.5rem 0 .25rem' }}><small>Dinçlik (isteğe bağlı)</small></p>
          <div className="chips">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" className={quality === n ? 'active' : ''} aria-pressed={quality === n} onClick={() => setQuality(quality === n ? null : n)}>{n}</button>
            ))}
          </div>
          <p style={{ margin: '.75rem 0 0' }}>
            <button className="primary small" disabled={busy}>Kaydet</button>{' '}
            <button type="button" className="small" onClick={() => setOpen(false)}>Vazgeç</button>
          </p>
        </form>
      ) : (
        <div className="emptyrow">
          <p className="muted">Bu sabah için uyku kaydı yok</p>
          <button className="small" onClick={edit}>Uyku ekle</button>
        </div>
      )}
      {err && <p className="error" style={{ marginTop: '.5rem' }}>{err}</p>}
      <p className="muted" style={{ margin: '.5rem 0 0' }}><small>{SLEEP_NOTE}</small></p>
    </section>
  )
}
