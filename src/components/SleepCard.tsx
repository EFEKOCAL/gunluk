import { useEffect, useState, type FormEvent } from 'react'
import { fmtMin } from '../format'
import { useDeleteSleep, useSaveSleep, useSleep, useSleepRange } from '../data/sleep'
import { SLEEP_NOTE, fmtClock, sleepMinutes } from '../sleep'
import { sleepButton, usualBed, validPending } from '../checkin'
import { addDays } from '../date'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const BED_KEY = 'pusula_yatis'
const clock = (d: Date) => fmtClock(d.getHours() * 60 + d.getMinutes())

// Seçili günün sabahı uyanılan uyku (date = uyanılan gün). Bugünse tek dokunuşla yatış/kalkış.
export default function SleepCard({ date, isToday = false }: { date: string; isToday?: boolean }) {
  const q = useSleep(date)
  const save = useSaveSleep()
  const del = useDeleteSleep()
  const [open, setOpen] = useState(false)
  const [bed, setBed] = useState('23:30')
  const [wake, setWake] = useState('07:00')
  const [quality, setQuality] = useState<number | null>(null)
  const [err, setErr] = useState('')
  const recent = useSleepRange(addDays(date, -14), date)
  const [pending, setPending] = useState(() => localStorage.getItem(BED_KEY))
  const [, setTick] = useState(0)
  useEffect(() => { // açık kalan sayfada düğme saate göre değişsin
    const t = setInterval(() => setTick((n) => n + 1), 60_000)
    return () => clearInterval(t)
  }, [])

  const log = q.data ?? null
  const busy = save.isPending || del.isPending

  function edit() {
    if (log) { setBed(log.bed_time); setWake(log.wake_time); setQuality(log.quality) }
    setErr('')
    setOpen(true)
  }

  const bedAt = validPending(new Date(), pending)
  const button = isToday ? sleepButton({ now: new Date(), pending, hasLogToday: log != null }) : null

  function storeBed(v: string | null) {
    if (v) localStorage.setItem(BED_KEY, v)
    else localStorage.removeItem(BED_KEY)
    setPending(v)
  }

  function wakeUp() {
    const now = new Date()
    const from = validPending(now, pending)
    setErr('')
    if (from) {
      save.mutate({ date, bed_time: clock(from), wake_time: clock(now), quality: null }, { onSuccess: () => storeBed(null), onError: (x) => setErr(msg(x)) })
      return
    }
    setBed(fmtClock(usualBed(recent.data ?? []) ?? 23 * 60 + 30))
    setWake(clock(now))
    setQuality(null)
    setOpen(true)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!bed || !wake) return setErr('Yatış ve kalkış saatini gir.')
    setErr('')
    save.mutate({ date, bed_time: bed, wake_time: wake, quality }, { onSuccess: () => { setOpen(false); if (isToday && !log) storeBed(null) }, onError: (x) => setErr(msg(x)) })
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
          <p>
            <span className="deger">{fmtMin(sleepMinutes(log.bed_time, log.wake_time))}</span>
            <small className="alt">{log.bed_time} – {log.wake_time}{log.quality != null && ` · dinçlik ${log.quality} / 5`}</small>
          </p>
          <span>
            <button className="small" onClick={edit}>Düzenle</button>{' '}
            <button className="small sessiz" disabled={busy} onClick={() => del.mutate(date, { onError: (x) => setErr(msg(x)) })}>Sil</button>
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
      {!open && !q.isPending && !q.isError && button && (
        <div className="emptyrow" style={{ marginTop: '.5rem' }}>
          {(button === 'bed' || button === 'both') && <button type="button" className="primary small" onClick={() => storeBed(new Date().toISOString())}>Yatıyorum</button>}
          {(button === 'wake' || button === 'both') && <button type="button" className="primary small" disabled={busy} onClick={wakeUp}>Kalktım</button>}
          {bedAt && (
            <>
              <p style={{ margin: 0 }}>{button === 'pending' && 'İyi geceler · '}Yatış {clock(bedAt)} yazıldı</p>
              <button type="button" className="small" disabled={busy} onClick={() => storeBed(null)}>Geri al</button>
            </>
          )}
        </div>
      )}
      {err && <p className="error" style={{ marginTop: '.5rem' }}>{err}</p>}
      <p className="aciklama">{SLEEP_NOTE}</p>
    </section>
  )
}
