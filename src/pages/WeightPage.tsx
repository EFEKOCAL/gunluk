import { useCallback, useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase, type Weight } from '../supabase'
import { addMonths, formatDate, formatKg, toDateStr, todayStr } from '../date'
import { computeTrend, weeklyRate } from '../trend'
import WeightForm from '../WeightForm'

const RANGES = [
  { key: '1A', label: '1A' },
  { key: '3A', label: '3A' },
  { key: '1Y', label: '1Y' },
  { key: 'all', label: 'Tümü' },
] as const
type RangeKey = (typeof RANGES)[number]['key']

function rangeStart(key: RangeKey): string | null {
  const t = todayStr()
  if (key === '1A') return addMonths(t, -1)
  if (key === '3A') return addMonths(t, -3)
  if (key === '1Y') return addMonths(t, -12)
  return null
}

export default function WeightPage() {
  const [rows, setRows] = useState<Weight[]>([]) // eskiden yeniye
  const [range, setRange] = useState<RangeKey>('all')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('weights').select('id,date,kg,note').order('date', { ascending: true })
    if (error) return setError('Yüklenemedi: ' + error.message)
    setError('')
    setRows((data ?? []).map((r) => ({ ...r, kg: Number(r.kg) })))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Trend tüm veri üzerinden hesaplanır, sonra aralığa göre süzülür.
  const all = useMemo(() => computeTrend(rows), [rows])
  const points = useMemo(() => {
    const start = rangeStart(range)
    return start ? all.filter((p) => p.date >= start) : all
  }, [all, range])

  // Her yeni segmentin başından önce boşluk satırı: çizgi orada kopar.
  const chartData = useMemo(() => {
    const out: { t: number; kg: number | null; trend: number | null }[] = []
    points.forEach((p, i) => {
      if (i > 0 && p.seg !== points[i - 1].seg) out.push({ t: Math.round((p.t + points[i - 1].t) / 2), kg: null, trend: null })
      out.push({ t: p.t, kg: p.kg, trend: p.trend })
    })
    return out
  }, [points])

  const yAxis = useMemo(() => {
    if (!points.length) return null
    const vals = points.flatMap((p) => [p.kg, p.trend])
    let lo = Math.min(...vals)
    let hi = Math.max(...vals)
    const pad = (hi - lo) * 0.12
    lo -= pad
    hi += pad
    if (hi - lo < 3) {
      const mid = (hi + lo) / 2
      lo = mid - 1.5
      hi = mid + 1.5
    }
    lo = Math.floor(lo * 2) / 2
    hi = Math.ceil(hi * 2) / 2
    const step = [0.5, 1, 2, 5].find((s) => (hi - lo) / s <= 6) ?? 10
    const ticks: number[] = []
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(v)
    return { domain: [lo, hi] as [number, number], ticks }
  }, [points])

  async function remove(r: Weight) {
    if (!confirm(`${formatDate(r.date)} kaydı silinsin mi?`)) return
    const { error } = await supabase.from('weights').delete().eq('id', r.id)
    if (error) return setError('Silinemedi: ' + error.message)
    load()
  }

  const lastRaw = rows[rows.length - 1]
  const lastTrend = all[all.length - 1]
  const min = points.length ? Math.min(...points.map((p) => p.kg)) : null
  const max = points.length ? Math.max(...points.map((p) => p.kg)) : null
  const periodDiff = points.length ? points[points.length - 1].trend - points[0].trend : null
  const rate = weeklyRate(all)
  // Trend ve değişim tek ondalık yeter; haftalık hız küçük olduğu için iki ondalık.
  const kg1 = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const signed = (n: number, digits = 1) => {
    // İşaret yuvarlanmış değere göre: −0,0 / +0,0 görünmesin
    const r = Math.round(n * 10 ** digits) / 10 ** digits
    return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  }
  // Seyrek eski veride tek başına kalan ölçümler de görünsün diye noktalar çok küçülmez.
  const dotR = range === '1A' || range === '3A' ? 3.5 : 3
  // Tümü'nde veri yıllara yayılabilir: eksende yıl da yazsın. Kısa aralıklarda gün ve ay yeterli.
  const fmtT = (t: number) =>
    new Date(t).toLocaleDateString('tr-TR', range === 'all' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })

  return (
    <>
      <section className="card">
        <h2>Kilo girişi</h2>
        <WeightForm onSaved={load} />
      </section>

      <section className="card">
        <div className="ranges">
          {RANGES.map((r) => (
            <button key={r.key} className={r.key === range ? 'active' : ''} onClick={() => setRange(r.key)}>
              {r.label}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
        {points.length === 0 || !yAxis ? (
          <p className="muted center">Bu aralıkta kayıt yok.</p>
        ) : (
          <div className="chart">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid vertical={false} stroke="var(--muted)" strokeOpacity={0.1} />
                <XAxis
                  dataKey="t"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={fmtT}
                  stroke="var(--muted)"
                  fontSize={12}
                />
                <YAxis
                  domain={yAxis!.domain}
                  ticks={yAxis!.ticks}
                  allowDataOverflow
                  tickFormatter={(v: number) => `${formatKg(v).replace(/,0$/, '')} kg`}
                  stroke="var(--muted)"
                  fontSize={12}
                  width={56}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    const p = payload?.[0]?.payload as { kg: number | null; trend: number | null } | undefined
                    if (!active || !p || p.kg == null || p.trend == null) return null
                    return (
                      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text)', padding: '.5rem .7rem', fontSize: '.85rem' }}>
                        <div style={{ marginBottom: 2 }}>{formatDate(toDateStr(new Date(Number(label))))}</div>
                        <div>Ölçüm: {formatKg(p.kg)} kg</div>
                        <div>Trend: {kg1(p.trend)} kg</div>
                      </div>
                    )
                  }}
                />
                {range === '1A' &&
                  points.map((p) => (
                    <ReferenceLine
                      key={p.date}
                      segment={[{ x: p.t, y: p.kg }, { x: p.t, y: p.trend }]}
                      stroke={p.kg > p.trend ? '#e8743b' : '#3aa76d'}
                      strokeWidth={1}
                      strokeOpacity={0.4}
                    />
                  ))}
                <Line name="Ölçüm" dataKey="kg" stroke="none" connectNulls={false} isAnimationActive={false}
                  dot={{ r: dotR, fill: 'var(--chart-daily)', fillOpacity: 0.7, stroke: 'none' }} activeDot={{ r: dotR + 2, fill: 'var(--chart-daily)', stroke: 'var(--card)', strokeWidth: 1.5 }} />
                <Line name="Trend" dataKey="trend" type="monotone" stroke="var(--chart-avg)" strokeWidth={3}
                  connectNulls={false} dot={false} activeDot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="legend">
          <span><i className="dot" /> Ölçüm</span>
          <span><i className="bar" /> Trend</span>
        </div>
        {lastRaw && lastTrend && (
          <dl className="stats">
            <div>
              <dt>Trend kilo</dt>
              <dd style={{ fontSize: '1.4rem' }}>{kg1(lastTrend.trend)} kg</dd>
              <small className="muted">son ölçüm {formatKg(lastRaw.kg)} kg · {formatDate(lastRaw.date).replace(/ \d{4}$/, '')}</small>
            </div>
            <div>
              <dt>Haftalık hız</dt>
              <dd>{rate != null ? `${signed(rate, 2)} kg/hafta` : '—'}</dd>
              {rate == null && <small className="muted">yeterli veri yok</small>}
            </div>
            {periodDiff != null && min != null && max != null && (
              <>
                <div><dt>Bu dönemde değişim</dt><dd>{signed(periodDiff)} kg</dd></div>
                <div><dt>En düşük / En yüksek</dt><dd>{formatKg(min)} / {formatKg(max)} kg</dd></div>
              </>
            )}
          </dl>
        )}
      </section>

      <section className="card">
        <h2>Kayıtlar</h2>
        <ul className="list">
          {[...rows].reverse().map((r) => (
            <li key={r.id}>
              <span>
                <strong>{formatDate(r.date)}</strong> · {formatKg(r.kg)} kg
                {r.note && <small className="muted"> — {r.note}</small>}
              </span>
              <button className="small danger" onClick={() => remove(r)}>Sil</button>
            </li>
          ))}
          {rows.length === 0 && <li className="muted">Henüz kayıt yok.</li>}
        </ul>
      </section>
    </>
  )
}
