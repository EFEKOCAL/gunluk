import { useCallback, useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase, type Weight } from '../supabase'
import { addDays, addMonths, formatDate, formatKg, parseDate, toDateStr, todayStr } from '../date'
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

  // 7 günlük hareketli ortalama tüm veri üzerinden hesaplanır, sonra aralığa göre süzülür.
  const points = useMemo(() => {
    const all = rows.map((r) => {
      const from = addDays(r.date, -6)
      const win = rows.filter((x) => x.date >= from && x.date <= r.date)
      const avg = win.reduce((s, x) => s + x.kg, 0) / win.length
      return { date: r.date, t: parseDate(r.date).getTime(), kg: r.kg, avg: Math.round(avg * 100) / 100 }
    })
    const start = rangeStart(range)
    return start ? all.filter((p) => p.date >= start) : all
  }, [rows, range])

  async function remove(r: Weight) {
    if (!confirm(`${formatDate(r.date)} kaydı silinsin mi?`)) return
    const { error } = await supabase.from('weights').delete().eq('id', r.id)
    if (error) return setError('Silinemedi: ' + error.message)
    load()
  }

  const last = rows[rows.length - 1]
  const first = rows[0]
  const min = points.length ? Math.min(...points.map((p) => p.kg)) : null
  const max = points.length ? Math.max(...points.map((p) => p.kg)) : null
  const diff = last && first ? last.kg - first.kg : null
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
        {points.length === 0 ? (
          <p className="muted center">Bu aralıkta kayıt yok.</p>
        ) : (
          <div className="chart">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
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
                  domain={['dataMin - 1', 'dataMax + 1']}
                  tickFormatter={(v: number) => `${Math.round(v)} kg`}
                  stroke="var(--muted)"
                  fontSize={12}
                  width={56}
                />
                <Tooltip
                  labelFormatter={(t) => formatDate(toDateStr(new Date(Number(t))))}
                  formatter={(v, name) => [`${formatKg(Number(v))} kg`, name]}
                  contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text)' }}
                />
                <Line name="Günlük" dataKey="kg" stroke="none" isAnimationActive={false}
                  dot={{ r: 3, fill: 'var(--chart-daily)', stroke: 'var(--chart-daily)' }} activeDot={{ r: 5 }} />
                <Line name="7 günlük ortalama" dataKey="avg" stroke="var(--chart-avg)" strokeWidth={3}
                  dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        <div className="legend">
          <span><i className="dot" /> Günlük</span>
          <span><i className="bar" /> 7 günlük ortalama</span>
        </div>
        {last && (
          <dl className="stats">
            <div><dt>Son değer</dt><dd>{formatKg(last.kg)} kg</dd></div>
            <div><dt>Başlangıçtan değişim</dt><dd>{diff! > 0 ? '+' : ''}{formatKg(diff!)} kg</dd></div>
            {min != null && max != null && (
              <>
                <div><dt>En düşük</dt><dd>{formatKg(min)} kg</dd></div>
                <div><dt>En yüksek</dt><dd>{formatKg(max)} kg</dd></div>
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
