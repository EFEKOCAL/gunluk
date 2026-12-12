import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { addDays, addMonths, formatDate, parseDate, todayStr, weekStart } from '../../date'
import { fmt } from '../../format'
import { courseName, fetchSessions, fmtAccuracy, fmtMin, isBlock, localDate, netOf, type Session } from '../../study'

const RANGES = [
  { key: '1H', label: '1H' },
  { key: '1A', label: '1A' },
  { key: '3A', label: '3A' },
  { key: 'all', label: 'Tümü' },
] as const
type RangeKey = (typeof RANGES)[number]['key']

// 1H: bu haftanın Pazartesi'si; diğerleri: aralık başı. Tümü: null.
function rangeStart(key: RangeKey): string | null {
  const t = todayStr()
  if (key === '1H') return weekStart(t)
  if (key === '1A') return addMonths(t, -1)
  if (key === '3A') return addMonths(t, -3)
  return null
}

// Ders renkleri: açık ve koyu temada ayırt edilir.
const PALETTE = ['#2f6fed', '#e8833a', '#3aa76d', '#c94fb0', '#d4a72c', '#8a63d2', '#2aa7b8', '#d33a3a']

const tipStyle = { background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text)', padding: '.5rem .7rem', fontSize: '.85rem' }
const Tip = ({ children }: { children: ReactNode }) => <div style={tipStyle}>{children}</div>

type Part = { name: string; color: string; h: number }
type Row = { k: string; total: number; parts: Part[]; [seg: string]: number | string | Part[] }

const Cta = () => (
  <>
    <Link to="/calisma/odak" className="cta" style={{ marginBottom: '.5rem' }}>Odak bloğu başlat</Link>
    <Link to="/calisma/kalici" className="cta secondary">Tekrar (Kalıcı)</Link>
  </>
)

export default function Dersler() {
  const [all, setAll] = useState<Session[] | null>(null)
  const [error, setError] = useState('')
  const [sel, setSel] = useState('all')
  const [range, setRange] = useState<RangeKey>('1A')
  const [shown, setShown] = useState(30)
  const reqId = useRef(0)

  const load = useCallback(async () => {
    const id = ++reqId.current
    try {
      const list = await fetchSessions()
      if (reqId.current !== id) return
      setAll(list)
      setError('')
    } catch (e) {
      if (reqId.current !== id) return
      setError('Yüklenemedi: ' + (e instanceof Error ? e.message : String(e)))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Ders takibi yalnızca Kendine Gel blokları; Kalıcı oturumları ayrı bölümde (süreleri derse eklenmez, çift sayılmasın).
  const sessions = useMemo(() => (all ? all.filter(isBlock) : null), [all])
  const reviews = useMemo(() => (all ?? []).filter((s) => !isBlock(s)), [all])

  // Dersler: en çok çalışılan önce (tüm zamanlar).
  const courses = useMemo(() => {
    const m = new Map<string, number>()
    ;(sessions ?? []).forEach((s) => m.set(courseName(s), (m.get(courseName(s)) ?? 0) + netOf(s)))
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n)
  }, [sessions])
  const colorOf = (name: string) => PALETTE[courses.indexOf(name) % PALETTE.length]

  const start = rangeStart(range)
  const rows = useMemo(
    () => (sessions ?? []).filter((s) => (sel === 'all' || courseName(s) === sel) && (!start || localDate(s.started_at) >= start)),
    [sessions, sel, start],
  )

  const daily = range === '1H'
  const chart = useMemo(() => {
    if (!rows.length) return { data: [] as Row[], segs: [] as string[] }
    const t = todayStr()
    const keyOf = (s: Session) => (daily ? localDate(s.started_at) : weekStart(localDate(s.started_at)))
    const first = daily ? weekStart(t) : start ? weekStart(start) : weekStart(localDate(rows[rows.length - 1].started_at))
    const last = daily ? addDays(first, 6) : weekStart(t)
    const step = daily ? 1 : 7
    const m = new Map<string, Map<string, number>>()
    for (let k = first; k <= last; k = addDays(k, step)) m.set(k, new Map())
    // İlk hafta tam olsun: aralık başından önceki, aynı haftadaki oturumlar da sayılır.
    ;(sessions ?? [])
      .filter((s) => (sel === 'all' || courseName(s) === sel) && localDate(s.started_at) >= first)
      .forEach((s) => {
        const k = keyOf(s)
        const cell = m.get(k)
        if (!cell) return
        cell.set(courseName(s), (cell.get(courseName(s)) ?? 0) + netOf(s))
      })
    const segs = sel === 'all' ? courses.filter((c) => [...m.values()].some((cell) => cell.has(c))) : [sel]
    const data: Row[] = [...m.entries()].map(([k, cell]) => {
      const parts = segs.map((c) => ({ name: c, color: sel === 'all' ? colorOf(c) : 'var(--chart-avg)', h: (cell.get(c) ?? 0) / 60 }))
      const row: Row = { k, total: parts.reduce((s, p) => s + p.h, 0), parts }
      segs.forEach((c, i) => (row[`s${i}`] = parts[i].h))
      return row
    })
    return { data, segs }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sessions, sel, start, daily, courses])

  const totalMin = rows.reduce((s, r) => s + netOf(r), 0)
  const distractions = rows.reduce((s, r) => s + r.distractions, 0)
  const rated = rows.filter((r) => r.focus_share != null)
  const avgFocus = rated.length ? (rated.reduce((s, r) => s + r.focus_share!, 0) / rated.length) * 100 : null
  const perCourse = useMemo(() => {
    const m = new Map<string, number>()
    rows.forEach((r) => m.set(courseName(r), (m.get(courseName(r)) ?? 0) + netOf(r)))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [rows])

  // Tekrar oturumları (Kalıcı): son 30 gün.
  const since = addDays(todayStr(), -30)
  const recent = reviews.filter((s) => localDate(s.started_at) >= since)
  const rvMin = recent.reduce((s, r) => s + r.minutes, 0)
  const rvAnswers = recent.reduce((s, r) => s + r.answers, 0)
  const rvCorrect = recent.reduce((s, r) => s + r.correct, 0)

  const fmtK = (k: string) =>
    parseDate(k).toLocaleDateString('tr-TR', daily ? { weekday: 'short' } : range === 'all' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })

  if (error && !sessions) {
    return (
      <>
        <Cta />
        <section className="card">
          <p className="error">{error}</p>
          <button onClick={load}>Tekrar dene</button>
        </section>
      </>
    )
  }
  if (!sessions) return <p className="muted center">Yükleniyor…</p>

  const noBlocks = (
    <section className="card">
      <h2>Dersler</h2>
      <p className="muted">Kendine Gel'de tamamladığın odak blokları burada kendiliğinden görünecek. Kendine Gel'de sağ alttaki rozetten Günlük hesabınla giriş yapman yeterli.</p>
      <Link to="/calisma/odak">Kendine Gel'i aç</Link>
    </section>
  )

  const reviewSection = reviews.length > 0 && (
    <section className="card">
      <h2>Tekrar oturumları (Kalıcı)</h2>
      <dl className="stats">
        <div><dt>Oturum (30 gün)</dt><dd>{recent.length.toLocaleString('tr-TR')}</dd></div>
        <div><dt>Toplam süre (30 gün)</dt><dd>{fmtMin(rvMin)}</dd></div>
        {rvAnswers > 0 && <div><dt>İlk denemede doğru</dt><dd>{fmtAccuracy(rvCorrect, rvAnswers)}<small className="muted">{rvCorrect}/{rvAnswers}</small></dd></div>}
      </dl>
      <ul className="list" style={{ marginTop: '.75rem' }}>
        {reviews.slice(0, 5).map((s) => (
          <li key={s.id}>
            <span>
              <strong>{new Date(s.started_at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</strong> · {courseName(s)}
              <small className="muted" style={{ display: 'block' }}>
                {[s.map, fmtMin(s.minutes), s.answers > 0 ? `${s.correct}/${s.answers} doğru` : ''].filter(Boolean).join(' · ')}
              </small>
            </span>
          </li>
        ))}
      </ul>
      <small className="muted">Tekrar süreleri ders süresine eklenmez.</small>
    </section>
  )

  if (all && all.length === 0) {
    return (
      <>
        <Cta />
        {noBlocks}
      </>
    )
  }

  if (sessions.length === 0) {
    return (
      <>
        <Cta />
        {noBlocks}
        {reviewSection}
      </>
    )
  }

  return (
    <>
      <Cta />
      {error && <p className="error">{error}</p>}
      <section className="card">
        <div className="ranges wrap">
          <button className={sel === 'all' ? 'active' : ''} onClick={() => { setSel('all'); setShown(30) }}>Tümü</button>
          {courses.map((c) => (
            <button key={c} className={sel === c ? 'active' : ''} onClick={() => { setSel(c); setShown(30) }}>{c}</button>
          ))}
        </div>
        <div className="ranges">
          {RANGES.map((r) => (
            <button key={r.key} className={r.key === range ? 'active' : ''} onClick={() => { setRange(r.key); setShown(30) }}>{r.label}</button>
          ))}
        </div>

        {rows.length === 0 ? (
          <p className="muted center">Bu aralıkta blok yok.</p>
        ) : (
          <>
            <h2 style={{ fontSize: '1rem' }}>{daily ? 'Günlük' : 'Haftalık'} net çalışma süresi (saat)</h2>
            <div className="chart">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chart.data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                  <CartesianGrid vertical={false} stroke="var(--muted)" strokeOpacity={0.1} />
                  <XAxis dataKey="k" tickFormatter={fmtK} minTickGap={daily ? 4 : 28} stroke="var(--muted)" fontSize={12} />
                  <YAxis tickFormatter={(v: number) => `${fmt(v, 0)} sa`} stroke="var(--muted)" fontSize={12} width={48} />
                  <Tooltip
                    cursor={{ fill: 'var(--muted)', fillOpacity: 0.1 }}
                    content={({ active, payload }) => {
                      const p = payload?.[0]?.payload as Row | undefined
                      if (!active || !p) return null
                      return (
                        <Tip>
                          <div style={{ marginBottom: 2 }}>{daily ? formatDate(p.k) : `${formatDate(p.k)} haftası`}</div>
                          {sel === 'all' && p.parts.filter((x) => x.h > 0).map((x) => (
                            <div key={x.name}><i className="swatch" style={{ background: x.color }} />{x.name}: {fmtMin(x.h * 60)}</div>
                          ))}
                          <div><strong>{fmtMin(p.total * 60)}</strong></div>
                        </Tip>
                      )
                    }}
                  />
                  {chart.segs.map((c, i) => (
                    <Bar key={c} dataKey={`s${i}`} stackId="a" fill={sel === 'all' ? colorOf(c) : 'var(--chart-avg)'} isAnimationActive={false} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            {sel === 'all' && chart.segs.length > 1 && (
              <div className="legend wrap">
                {chart.segs.map((c) => (
                  <span key={c}><i className="swatch" style={{ background: colorOf(c) }} />{c}</span>
                ))}
              </div>
            )}

            <dl className="stats">
              <div><dt>Toplam süre (net)</dt><dd>{fmtMin(totalMin)}</dd></div>
              <div><dt>Blok</dt><dd>{rows.length.toLocaleString('tr-TR')}</dd></div>
              <div><dt>Ort. odak oranı</dt><dd>{avgFocus != null ? `%${fmt(avgFocus, 0)}` : '—'}</dd></div>
              <div><dt>Toplam dağılma</dt><dd>{distractions.toLocaleString('tr-TR')}</dd></div>
            </dl>
            {sel === 'all' && perCourse.length > 0 && (
              <ul className="list" style={{ marginTop: '.75rem' }}>
                {perCourse.map(([n, m]) => (
                  <li key={n}>
                    <span><i className="swatch" style={{ background: colorOf(n) }} />{n}</span>
                    <span className="muted">{fmtMin(m)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h2>Odak blokları</h2>
        <ul className="list">
          {rows.slice(0, shown).map((s) => (
            <li key={s.id}>
              <span>
                <strong>{new Date(s.started_at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</strong> · {courseName(s)}
                <small className="muted" style={{ display: 'block' }}>
                  {[
                    s.task && s.task !== courseName(s) ? s.task : '',
                    s.net_minutes != null ? `${fmtMin(s.net_minutes)} net · ${fmtMin(s.minutes)} zamanlayıcı` : `${fmtMin(s.minutes)} zamanlayıcı`,
                    s.focus_share != null ? `%${fmt(s.focus_share * 100, 0)} odak` : 'odak puanlanmadı',
                    `${s.distractions} dağılma`,
                  ].filter(Boolean).join(' · ')}
                </small>
              </span>
            </li>
          ))}
          {rows.length === 0 && <li className="muted">Blok yok.</li>}
        </ul>
        {rows.length > shown && <button onClick={() => setShown(shown + 30)}>Daha fazla</button>}
      </section>

      {reviewSection}
    </>
  )
}
