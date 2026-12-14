import { useState, type FormEvent } from 'react'
import { fmtNum, parseNum } from '../format'
import { useAddWater, useDeleteWater, useWater } from '../data/water'
import { WATER_NOTE, waterTarget, type WaterSex } from '../water'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const QUICK = [150, 250, 500]
const BODY = 'M10 10 H38 L36 62 Q36 66 32 66 H16 Q12 66 12 62 Z'

// Sürahi: gövde clipPath ile kırpılır, su alttan yukarı dolar (taşma yok).
function Pitcher({ pct, full }: { pct: number; full: boolean }) {
  return (
    <svg className="pitcher" viewBox="0 0 52 72" aria-hidden="true">
      <defs><clipPath id="pitcher-body"><path d={BODY} /></clipPath></defs>
      <g clipPath="url(#pitcher-body)">
        <rect className="pitcher-water" x="0" y="10" width="52" height="56" style={{ transform: `translateY(${(1 - pct) * 56}px)` }} />
      </g>
      <path className="pitcher-line" d={BODY} />
      <path className="pitcher-line" d="M38 18 Q47 18 47 29 Q47 40 37 40" />
      {full && <text x="24" y="44" textAnchor="middle" className="pitcher-check">✓</text>}
    </svg>
  )
}

export default function WaterCard({ date, kg, heightCm, sex }: { date: string; kg: number | null; heightCm: number | null; sex: WaterSex }) {
  const q = useWater(date)
  const add = useAddWater()
  const del = useDeleteWater()
  const [other, setOther] = useState(false)
  const [amount, setAmount] = useState('')
  const [info, setInfo] = useState(false)
  const [err, setErr] = useState('')

  const logs = q.data ?? []
  const total = logs.reduce((s, l) => s + l.ml, 0)
  const t = kg != null ? waterTarget(kg, heightCm, sex) : null
  const pct = t ? Math.min(1, total / t.target) : 0
  const busy = add.isPending || del.isPending
  const last = logs[logs.length - 1]

  function put(ml: number) {
    setErr('')
    add.mutate({ date, ml }, { onSuccess: () => { setOther(false); setAmount('') }, onError: (e) => setErr(msg(e)) })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const v = parseNum(amount)
    if (v == null || !Number.isInteger(v) || v < 1 || v > 3000) return setErr('1 ile 3000 mL arasında tam sayı gir.')
    put(v)
  }

  return (
    <section className="card water-card">
      <h2>Su</h2>
      {q.isPending ? (
        <p className="muted">Yükleniyor…</p>
      ) : q.isError ? (
        <>
          <p className="error">{msg(q.error)}</p>
          <button onClick={() => q.refetch()}>Tekrar dene</button>
        </>
      ) : (
        <div className="water-body">
          <Pitcher pct={pct} full={Boolean(t) && total >= t!.target} />
          <div className="water-main">
            <p className="big" style={{ margin: 0 }}>
              {fmtNum(total)}
              {t ? <small className="muted"> / {fmtNum(t.target)} mL</small> : <small className="muted"> mL</small>}
            </p>
            {t ? (
              <p className="muted" style={{ margin: 0 }}>
                <small>
                  Önerilen aralık {fmtNum(t.min)}–{fmtNum(t.max)} mL{' '}
                  <button type="button" className="linkbtn" aria-expanded={info} aria-label="Hedef nasıl hesaplandı" onClick={() => setInfo((v) => !v)}>ⓘ</button>
                </small>
              </p>
            ) : (
              <p className="muted" style={{ margin: 0 }}><small>Hedef için kilo gir</small></p>
            )}
            {info && <p className="muted" style={{ margin: '.25rem 0 0' }}><small>{WATER_NOTE}</small></p>}
            <div className="water-quick">
              {QUICK.map((ml) => (
                <button key={ml} className="small" disabled={busy} onClick={() => put(ml)} aria-label={`${ml} mL ekle`}>+{ml}</button>
              ))}
              <button className="small" aria-expanded={other} onClick={() => setOther((v) => !v)}>Diğer</button>
            </div>
            {other && (
              <form className="inlinekg" onSubmit={submit} style={{ marginTop: '.5rem' }}>
                <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Miktar (mL)" autoFocus />
                <span className="muted">mL</span>
                <button className="primary small" disabled={busy}>Ekle</button>
              </form>
            )}
            {last && (
              <p style={{ margin: '.5rem 0 0' }}>
                <button className="linkbtn" disabled={busy} onClick={() => { setErr(''); del.mutate(last.id, { onError: (e) => setErr(msg(e)) }) }}>Son eklemeyi geri al ({fmtNum(last.ml)} mL)</button>
              </p>
            )}
            <p className="muted" style={{ margin: '.5rem 0 0' }}><small>Saatte 1 litreden fazlasını bir kerede içme.</small></p>
            {err && <p className="error" style={{ marginTop: '.5rem' }}>{err}</p>}
          </div>
        </div>
      )}
    </section>
  )
}
