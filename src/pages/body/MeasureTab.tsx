import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useQueryClient } from '@tanstack/react-query'
import { supabase, type Measurement } from '../../supabase'
import { daysBetween, formatDate, nextMeasureDate, parseDate, toDateStr, todayStr } from '../../date'
import { fmt, parseNum, toInput } from '../../format'
import { computeTrend, trendAt } from '../../trend'
import type { Profile } from '../../profile'
import { fetchAllPages } from '../../lib/fetchAll'
import { useSelectedDate } from '../../selectedDate'
import { useProfile } from '../../data/profile'
import { useAllWeights } from '../../data/weights'
import { DAY_KEY } from '../../data/day'
import { bmi, bmiClass, bodyFat, leanMass } from './bodyMath'

const COLS = 'id,date,waist_cm,neck_cm,hip_cm,chest_cm,arm_cm,thigh_cm,note'
const EMPTY = { waist1: '', waist2: '', neck1: '', neck2: '', hip: '', chest: '', arm: '', thigh: '', note: '' }

const LIST_FIELDS = [
  ['waist_cm', 'bel'], ['neck_cm', 'boyun'], ['hip_cm', 'kalça'],
  ['chest_cm', 'göğüs'], ['arm_cm', 'kol'], ['thigh_cm', 'uyluk'],
] as const

type SeriesKey = 'waist_cm' | 'neck_cm' | 'hip_cm' | 'fat' | 'whr' | 'chest_cm' | 'arm_cm' | 'thigh_cm'
// minSpan: eksenin en az kapsayacağı aralık; digits: gösterim ondalığı
const SERIES: { key: SeriesKey; label: string; unit: string; digits: number; minSpan: number; optional?: boolean }[] = [
  { key: 'waist_cm', label: 'Bel', unit: 'cm', digits: 1, minSpan: 4 },
  { key: 'neck_cm', label: 'Boyun', unit: 'cm', digits: 1, minSpan: 4 },
  { key: 'hip_cm', label: 'Kalça', unit: 'cm', digits: 1, minSpan: 4 },
  { key: 'fat', label: 'Vücut yağı %', unit: '%', digits: 1, minSpan: 3 },
  { key: 'whr', label: 'Bel/boy', unit: '', digits: 2, minSpan: 0.05 },
  { key: 'chest_cm', label: 'Göğüs', unit: 'cm', digits: 1, minSpan: 4, optional: true },
  { key: 'arm_cm', label: 'Kol', unit: 'cm', digits: 1, minSpan: 4, optional: true },
  { key: 'thigh_cm', label: 'Uyluk', unit: 'cm', digits: 1, minSpan: 4, optional: true },
]

const num = (x: unknown) => (x == null ? null : Number(x))

// İki ölçüm doluysa ortalama (0,1'e yuvarlı); biri doluysa o; ikisi de boşsa null.
function average(a: number | null, b: number | null): number | null {
  const v = [a, b].filter((x): x is number => x != null)
  return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 : null
}

function valueOf(m: Measurement, key: SeriesKey, p: Profile | null): number | null {
  if (key === 'fat') return bodyFat(p?.sex ?? null, p?.height_cm ?? null, m.waist_cm, m.neck_cm, m.hip_cm)
  if (key === 'whr') return m.waist_cm != null && p?.height_cm ? m.waist_cm / p.height_cm : null
  return m[key]
}

function niceAxis(vals: number[], minSpan: number) {
  let lo = Math.min(...vals)
  let hi = Math.max(...vals)
  const pad = (hi - lo) * 0.12
  lo -= pad
  hi += pad
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2
    lo = mid - minSpan / 2
    hi = mid + minSpan / 2
  }
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10].find((s) => (hi - lo) / s <= 6) ?? 20
  lo = Math.floor(lo / step + 1e-9) * step
  hi = Math.ceil(hi / step - 1e-9) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 1000; v += step) ticks.push(Math.round(v * 1000) / 1000)
  return { domain: [lo, hi] as [number, number], ticks }
}

export default function MeasureTab() {
  const qc = useQueryClient()
  const { date: selected } = useSelectedDate()
  const [rows, setRows] = useState<Measurement[]>([]) // eskiden yeniye
  const [listLoaded, setListLoaded] = useState(false)
  const weightsQ = useAllWeights()
  const weights = weightsQ.data
  const profileQ = useProfile()
  const profile: Profile | null = profileQ.data ?? null
  const profileReady = !profileQ.isPending
  const [date, setDate] = useState(selected)
  useEffect(() => setDate(selected), [selected]) // ortak gün değişince (ör. ?tarih= ile gelince) form tarihi de eşlenir
  const [f, setF] = useState(EMPTY)
  const [series, setSeries] = useState<SeriesKey>('waist_cm')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loadedDate, setLoadedDate] = useState<string | null>(null)
  const [formError, setFormError] = useState("")
  const [nonce, setNonce] = useState(0)

  const loadList = useCallback(async () => {
    const m = await fetchAllPages<Record<string, unknown>>(() =>
      supabase.from('measurements').select(COLS).order('date', { ascending: true }).order('id', { ascending: true }),
    )
    if (m.error) return setError('Yüklenemedi: ' + m.error.message)
    setError('')
    setListLoaded(true)
    setRows(m.data.map((r) => ({
      id: r.id as string, date: r.date as string, note: (r.note as string | null) ?? null,
      waist_cm: num(r.waist_cm), neck_cm: num(r.neck_cm), hip_cm: num(r.hip_cm),
      chest_cm: num(r.chest_cm), arm_cm: num(r.arm_cm), thigh_cm: num(r.thigh_cm),
    })))
  }, [])

  useEffect(() => {
    loadList()
  }, [loadList])

  // Tarih değişince o günün kaydını forma yükle. Eski isteğin yanıtı yeni tarihe yazılmasın.
  useEffect(() => {
    let cancelled = false
    setSaved(false)
    setLoadedDate(null)
    setFormError('')
    supabase.from('measurements').select(COLS).eq('date', date).maybeSingle().then(({ data, error }) => {
      if (cancelled) return
      if (error) {
        setF(EMPTY)
        return setFormError('Yüklenemedi: ' + error.message)
      }
      setLoadedDate(date)
      setF(data
        ? {
            waist1: toInput(num(data.waist_cm)), waist2: '', neck1: toInput(num(data.neck_cm)), neck2: '',
            hip: toInput(num(data.hip_cm)), chest: toInput(num(data.chest_cm)), arm: toInput(num(data.arm_cm)),
            thigh: toInput(num(data.thigh_cm)), note: data.note ?? '',
          }
        : EMPTY)
    })
    return () => {
      cancelled = true
    }
  }, [date, nonce])

  const formReady = loadedDate === date

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!formReady) return
    setSaved(false)
    if (date > todayStr()) return setError('Gelecek bir tarihe ölçü girilemez.')
    const raw = [f.waist1, f.waist2, f.neck1, f.neck2, f.hip, f.chest, f.arm, f.thigh].map(parseNum)
    if (raw.some((v) => v != null && !(v >= 10 && v <= 250))) return setError('Ölçüler 10 ile 250 cm arasında olmalı.')
    const [w1, w2, n1, n2, hip, chest, arm, thigh] = raw
    const rec = { waist_cm: average(w1, w2), neck_cm: average(n1, n2), hip_cm: hip, chest_cm: chest, arm_cm: arm, thigh_cm: thigh }
    if (Object.values(rec).every((v) => v == null)) return setError('En az bir ölçü gir.')
    setBusy(true)
    setError('')
    const { error } = await supabase
      .from('measurements')
      .upsert({ date, ...rec, note: f.note.trim() || null }, { onConflict: 'user_id,date' })
    setBusy(false)
    if (error) return setError('Kaydedilemedi: ' + error.message)
    setSaved(true)
    qc.invalidateQueries({ queryKey: DAY_KEY }) // Gün sayfasının "ölçüm günü" kartı
    loadList()
  }

  async function remove(m: Measurement) {
    if (!confirm(`${formatDate(m.date)} kaydı silinsin mi?`)) return
    const { error } = await supabase.from('measurements').delete().eq('id', m.id)
    if (error) return setError('Silinemedi: ' + error.message)
    qc.invalidateQueries({ queryKey: DAY_KEY })
    loadList()
  }

  const trend = useMemo(() => computeTrend(weights ?? []), [weights])
  const today = todayStr()
  // "Son ölçüm": bugünden ileri tarihli kayıtlar sayılmaz.
  const last = [...rows].reverse().find((r) => r.date <= today)
  const next = nextMeasureDate(last?.date ?? null, profile?.measure_weekday ?? 1, today)
  const untilNext = daysBetween(today, next)
  const height = profile?.height_cm ?? null
  const ana = last ? trendAt(trend, last.date) : null
  const fat = last ? valueOf(last, 'fat', profile) : null
  const whr = last ? valueOf(last, 'whr', profile) : null
  const b = ana != null && height ? bmi(ana, height) : null
  const profileLink = <Link to="/profil">Profil'de boy ve cinsiyeti gir</Link>
  const needsHeightSex = profileReady && (!height || !profile?.sex)

  const hasData = (k: SeriesKey) => rows.some((r) => valueOf(r, k, profile) != null)
  const chips = SERIES.filter((s) => !s.optional || hasData(s.key))
  const meta = SERIES.find((s) => s.key === series)!
  const pts = useMemo(
    () => rows.flatMap((r) => {
      const v = valueOf(r, series, profile)
      if (v == null) return []
      return [{ t: parseDate(r.date).getTime(), v: meta.key === 'fat' ? Math.round(v * 10) / 10 : v }]
    }),
    [rows, series, profile, meta.key],
  )
  const axis = useMemo(() => (pts.length >= 2 ? niceAxis(pts.map((p) => p.v), meta.minSpan) : null), [pts, meta.minSpan])
  const spanDays = pts.length >= 2 ? (pts[pts.length - 1].t - pts[0].t) / 86400000 : 0
  const fmtT = (t: number) =>
    new Date(t).toLocaleDateString('tr-TR', spanDays > 330 ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })
  const fmtV = (v: number) => fmt(v, meta.digits) + (meta.unit ? ' ' + meta.unit : '')

  const field = (key: keyof typeof EMPTY, label: string, ph = '') => (
    <label>{label}
      <input inputMode="decimal" placeholder={ph} value={f[key]} onChange={(e) => { setSaved(false); setF({ ...f, [key]: e.target.value }) }} />
    </label>
  )
  const hipMain = profile?.sex === 'kadin'

  return (
    <>
      <details className="card">
        <summary>Nasıl ölçülür?</summary>
        <ul>
          <li>İki haftada bir, ölçüm gününde, sabah, tuvaletten sonra, aç karnına ölç.</li>
          <li>Bel: göbek hizasından, nefes rahatça verilmişken.</li>
          <li>Boyun: gırtlağın hemen altından.</li>
          <li>Kalça: en geniş yerden.</li>
          <li>Mezura cilde değsin ama sıkmasın.</li>
        </ul>
      </details>

      <section className="card">
        {listLoaded && profileReady && (
          <p style={untilNext < 0 ? { color: 'var(--danger)', fontWeight: 600 } : undefined} className={untilNext < 0 ? undefined : 'muted'}>
            {!last && untilNext !== 0 && `İlk ölçümünü yap: ${formatDate(next, true)}`}
            {!last && untilNext === 0 && 'İlk ölçümünü yap: bugün'}
            {last && untilNext === 0 && 'Bugün ölçüm günü'}
            {last && untilNext < 0 && `Ölçüm ${-untilNext} gün gecikti`}
            {last && untilNext > 0 && `Sonraki ölçüm: ${formatDate(next, true).replace(/ \d{4} /, ' ')} · ${untilNext} gün sonra`}
          </p>
        )}
        <h2>Ölçü girişi</h2>
        <form className="form" onSubmit={submit}>
          <label>Tarih
            <input type="date" required max={todayStr()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
          {!formReady && !formError && <p className="muted">Yükleniyor…</p>}
          {formError && (
            <p className="error">{formError} <button type="button" className="small" onClick={() => setNonce(nonce + 1)}>Tekrar dene</button></p>
          )}
          <fieldset disabled={!formReady} style={{ border: 0, padding: 0, margin: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '.75rem', opacity: formReady ? 1 : 0.5 }}>
          <div className="row2">
            {field('waist1', 'Bel, 1. ölçüm (cm)', '88,5')}
            {field('waist2', 'Bel, 2. ölçüm (isteğe bağlı)')}
            {field('neck1', 'Boyun, 1. ölçüm (cm)', '38,0')}
            {field('neck2', 'Boyun, 2. ölçüm (isteğe bağlı)')}
          </div>
          {hipMain && field('hip', 'Kalça (cm)')}
          <details>
            <summary>Diğer ölçüler</summary>
            <div className="form-inner">
              {!hipMain && field('hip', 'Kalça (cm)')}
              {field('chest', 'Göğüs (cm)')}
              {field('arm', 'Kol (cm)')}
              {field('thigh', 'Uyluk (cm)')}
            </div>
          </details>
          <label>Not (isteğe bağlı)
            <input value={f.note} onChange={(e) => { setSaved(false); setF({ ...f, note: e.target.value }) }} />
          </label>
          {error && <p className="error">{error}</p>}
          {saved && <p className="ok">Kaydedildi.</p>}
          <button className="primary" disabled={busy}>Kaydet</button>
          </fieldset>
        </form>
      </section>

      {last && (
        <section className="card">
          <h2>Hesaplanan değerler</h2>
          <p className="muted"><small>{formatDate(last.date)} ölçümüne göre</small></p>
          <dl className="stats">
            <div>
              <dt>BMI</dt>
              <dd>{b != null ? `${fmt(b)} ` : '—'}{b != null && <small className="muted">{bmiClass(b)}</small>}</dd>
              {profileReady && !height && <small>{profileLink}</small>}
            </div>
            <div>
              <dt>Vücut yağı (tahmini)</dt>
              <dd>{fat != null ? `%${fmt(fat)}` : '—'}</dd>
              {needsHeightSex && <small>{profileLink}</small>}
            </div>
            <div>
              <dt>Yağsız kütle</dt>
              <dd>{ana != null && fat != null ? `${fmt(leanMass(ana, fat))} kg` : '—'}</dd>
              {needsHeightSex && <small>{profileLink}</small>}
            </div>
            <div>
              <dt>Bel / boy oranı</dt>
              <dd>{whr != null ? fmt(whr, 2) : '—'}</dd>
              {profileReady && !height ? <small>{profileLink}</small> : <small className="muted">0,50 altı sağlıklı kabul edilir</small>}
            </div>
          </dl>
        </section>
      )}

      <section className="card">
        <div className="ranges wrap">
          {chips.map((s) => (
            <button key={s.key} className={s.key === series ? 'active' : ''} onClick={() => setSeries(s.key)}>{s.label}</button>
          ))}
        </div>
        {!axis ? (
          <p className="muted center">Grafik için en az 2 ölçüm gerekli</p>
        ) : (
          <div className="chart">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={pts} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fmtT} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} />
                <YAxis domain={axis.domain} ticks={axis.ticks} allowDataOverflow tickFormatter={(v: number) => fmt(v, meta.digits).replace(/,0$/, '')} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} width={48} />
                <Tooltip
                  content={({ active, payload }) => {
                    const p = payload?.[0]?.payload as { t: number; v: number } | undefined
                    if (!active || !p) return null
                    return (
                      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)', padding: '.5rem .7rem', fontSize: '.85rem' }}>
                        <div style={{ marginBottom: 2 }}>{formatDate(toDateStr(new Date(p.t)))}</div>
                        <div>{meta.label}: {fmtV(p.v)}</div>
                      </div>
                    )
                  }}
                />
                <Line dataKey="v" stroke="var(--chart-avg)" strokeWidth={1.5} isAnimationActive={false}
                  dot={{ r: 3, fill: 'var(--chart-avg)', stroke: 'none' }} activeDot={{ r: 5, fill: 'var(--chart-avg)', stroke: 'var(--card)', strokeWidth: 1.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Kayıtlar</h2>
        <ul className="list">
          {[...rows].reverse().map((m) => (
            <li key={m.id}>
              <span>
                <strong>{formatDate(m.date)}</strong>
                <small className="muted"> — {LIST_FIELDS.filter(([k]) => m[k] != null).map(([k, l]) => `${l} ${fmt(m[k]!)}`).join(' · ')}</small>
              </span>
              <button className="small danger" onClick={() => remove(m)}>Sil</button>
            </li>
          ))}
          {rows.length === 0 && <li className="muted">Henüz kayıt yok.</li>}
        </ul>
      </section>
    </>
  )
}
