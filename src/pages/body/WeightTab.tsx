import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase, type Weight } from '../../supabase'
import { addDays, addMonths, daysBetween, formatDate, formatKg, parseDate, toDateStr, todayStr, weekStart } from '../../date'
import { computeTrend, weeklyRate } from '../../trend'
import { fmt, signed } from '../../format'
import { useProfile } from '../../data/profile'
import { WEIGHTS_KEY, useAllWeights } from '../../data/weights'
import WeightForm from '../../WeightForm'
import Ipucu from '../../components/Ipucu'
import { useSelectedDate } from '../../selectedDate'
import { genisMi, useGenis } from '../../genis'

const RANGES = [
  { key: '1A', label: '1A' },
  { key: '3A', label: '3A' },
  { key: '1Y', label: '1Y' },
  { key: 'all', label: 'Tümü' },
] as const
type RangeKey = (typeof RANGES)[number]['key']

// Kova uzunluğu (hafta). 2 haftalıkta kovalar kaymasın diye sabit bir Pazartesi'ye (2000-01-03) göre hizalanır.
const BUCKET_ANCHOR = '2000-01-03'
const CHART_BUCKETS = 12
const WEEKS_SHOWN = 4
const ROWS_SHOWN = 7
function bucketStart(date: string, k: number): string {
  const ws = weekStart(date)
  const w = daysBetween(BUCKET_ANCHOR, ws) / 7
  return addDays(ws, -7 * (((w % k) + k) % k))
}

function rangeStart(key: RangeKey): string | null {
  const t = todayStr()
  if (key === '1A') return addMonths(t, -1)
  if (key === '3A') return addMonths(t, -3)
  if (key === '1Y') return addMonths(t, -12)
  return null
}

export default function WeightTab() {
  const qc = useQueryClient()
  const weightsQ = useAllWeights() // tüm geçmiş, eskiden yeniye
  const profileQ = useProfile()
  const { date: selected } = useSelectedDate()
  const [range, setRange] = useState<RangeKey>(() => (genisMi() ? '3A' : 'all')) // geniş ekranda yakın dönem ayrıntısı öne çıkar
  const genis = useGenis()
  const [actionError, setActionError] = useState('')
  const [showAllRows, setShowAllRows] = useState(false)
  const [showAllWeeks, setShowAllWeeks] = useState(false)
  const [bucketWeeks, setBucketWeeks] = useState<1 | 2>(1)

  const rows = useMemo<Weight[]>(() => weightsQ.data ?? [], [weightsQ.data])
  const profile = profileQ.data ?? null
  const profileReady = !profileQ.isPending
  const error = actionError || (weightsQ.error ? weightsQ.error.message : '')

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

  const goal = profile?.goal_kg ?? null
  // Hedef ana kilodan yüksekse (kilo alma) trend üstü tartım olumlu; hedef yoksa nötr.
  const gaining = goal != null && points.length > 0 && goal > points[points.length - 1].trend

  const yAxis = useMemo(() => {
    if (!points.length) return null
    const vals = points.flatMap((p) => [p.kg, p.trend])
    // Hedef, görünür verinin min/max aralığına 3 kg'dan yakınsa eksene katılır.
    const goalInView = goal != null && goal >= Math.min(...vals) - 3 && goal <= Math.max(...vals) + 3
    if (goalInView) vals.push(goal)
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
    return { domain: [lo, hi] as [number, number], ticks, goalInView }
  }, [points, goal])

  async function remove(r: Weight) {
    if (!confirm(`${formatDate(r.date)} kaydı silinsin mi?`)) return
    const { error } = await supabase.from('weights').delete().eq('id', r.id)
    if (error) return setActionError('Silinemedi: ' + error.message)
    setActionError('')
    qc.invalidateQueries({ queryKey: WEIGHTS_KEY })
  }

  // "Son ölçüm" ve ana kilo: bugünden ileri tarihli kayıtlar sayılmaz.
  const today = todayStr()
  const pastRows = useMemo(() => rows.filter((r) => r.date <= today), [rows, today])
  const selectedRow = rows.find((r) => r.date === selected)
  const lastRaw = pastRows[pastRows.length - 1]
  const lastTrend = [...all].reverse().find((p) => p.date <= today)
  const min = points.length ? Math.min(...points.map((p) => p.kg)) : null
  const max = points.length ? Math.max(...points.map((p) => p.kg)) : null
  const periodDiff = points.length ? points[points.length - 1].trend - points[0].trend : null
  const rate = weeklyRate(all)
  // Ana kilo ve değişim tek ondalık yeter; haftalık hız küçük olduğu için iki ondalık.
  const kg1 = (n: number) => fmt(n, 1)

  // Hedefe kalan ve tahmini varış
  let goalMain = ''
  let goalSub = ''
  if (goal != null && lastTrend) {
    const diff = goal - lastTrend.trend
    if (Math.abs(diff) < 0.2) {
      goalMain = 'Hedefe ulaştın'
    } else {
      goalMain = `kalan ${kg1(Math.abs(diff))} kg`
      if (rate == null) goalSub = 'tahmin için yeterli veri yok'
      else if (rate * diff <= 0) goalSub = 'şu anki gidişle hedefe yaklaşmıyorsun'
      else {
        const weeks = Math.abs(diff) / Math.abs(rate)
        goalSub = weeks > 104
          ? '2 yıldan uzun'
          : parseDate(addDays(todayStr(), Math.round(weeks * 7))).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
      }
    }
  }

  // Kova ortalamaları (1 ya da 2 hafta, Pazartesi başlangıçlı): ham ölçümlerin ortalaması, seçili grafik aralığından bağımsız.
  const span = bucketWeeks * 7
  const bucketMap = useMemo(() => {
    const m = new Map<string, { sum: number; n: number }>()
    rows.forEach((r) => {
      const k = bucketStart(r.date, bucketWeeks)
      const e = m.get(k) ?? { sum: 0, n: 0 }
      e.sum += r.kg
      e.n++
      m.set(k, e)
    })
    return m
  }, [rows, bucketWeeks])

  const weeks = useMemo(
    () =>
      [...bucketMap.entries()]
        .sort((a, b) => b[0].localeCompare(a[0]))
        .map(([start, e]) => {
          const avg = e.sum / e.n
          const prev = bucketMap.get(addDays(start, -span))
          return { start, avg, n: e.n, diff: prev ? avg - prev.sum / prev.n : null }
        }),
    [bucketMap, span],
  )

  // Grafik: bugünün kovasında biten son 12 kova. Bitmemiş (içinde bulunulan) kova soluk ve kesikli.
  const bucketChart = useMemo(() => {
    const cur = bucketStart(today, bucketWeeks)
    const out: { start: string; avg: number | null; cur: number | null; partial: boolean; n: number; diff: number | null }[] = []
    for (let i = CHART_BUCKETS - 1; i >= 0; i--) {
      const start = addDays(cur, -span * i)
      const e = bucketMap.get(start)
      const avg = e ? e.sum / e.n : null
      const prev = bucketMap.get(addDays(start, -span))
      const partial = i === 0
      out.push({ start, avg: partial ? null : avg, cur: null, partial, n: e?.n ?? 0, diff: e && prev ? avg! - prev.sum / prev.n : null })
    }
    // Kesikli parça: son tam kovadan içinde bulunulan kovaya.
    const last = out[out.length - 1]
    const lastAvg = bucketMap.get(last.start)
    if (lastAvg) {
      last.cur = lastAvg.sum / lastAvg.n
      const before = out[out.length - 2]
      if (before.avg != null) before.cur = before.avg
    }
    return out
  }, [bucketMap, bucketWeeks, span, today])
  const hasBucketData = bucketChart.some((b) => b.avg != null || b.cur != null)

  function weekLabel(start: string): string {
    const end = addDays(start, span - 1)
    const a = parseDate(start)
    const b = parseDate(end)
    const mon = (d: Date) => d.toLocaleDateString('tr-TR', { month: 'short' })
    if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${mon(b)} ${b.getFullYear()}`
    const y = a.getFullYear() !== b.getFullYear() ? ` ${a.getFullYear()}` : ''
    return `${a.getDate()} ${mon(a)}${y} – ${b.getDate()} ${mon(b)} ${b.getFullYear()}`
  }
  // Tümü'nde eksen ay başlarını gösterir (aynı ay iki kez yazılmasın), en çok 6 etiket.
  const monthTicks = useMemo(() => {
    if (range !== 'all' || points.length < 2) return undefined
    const [a, b] = [points[0].t, points[points.length - 1].t]
    const out: number[] = []
    for (const d = new Date(new Date(a).getFullYear(), new Date(a).getMonth() + 1, 1); d.getTime() <= b; d.setMonth(d.getMonth() + 1)) out.push(d.getTime())
    const n = Math.ceil(out.length / 6)
    return out.length >= 2 ? out.filter((_, i) => i % n === 0) : undefined
  }, [points, range])
  // Seyrek eski veride tek başına kalan ölçümler de görünsün diye noktalar çok küçülmez.
  const dotR = range === '1A' || range === '3A' ? 3.5 : 3
  // Tümü'nde veri yıllara yayılabilir: eksende yıl da yazsın. Kısa aralıklarda gün ve ay yeterli.
  const fmtT = (t: number) =>
    new Date(t).toLocaleDateString('tr-TR', range === 'all' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })

  return (
    <>
      <section className="card i-ana">
        {lastRaw && lastTrend && (
          <>
            <p className="ust-etiket">Ana kilo</p>
            <p className="big">{kg1(lastTrend.trend)} <small>kg</small></p>
            <p className="muted"><small>
              son ölçüm {formatKg(lastRaw.kg)} kg, {formatDate(lastRaw.date).replace(/ \d{4}$/, '')}
            </small></p>
            <p className="aciklama" style={{ marginBottom: '1rem' }}>Ana kilo: günlük su ve yemek oynamalarından arındırılmış eğilim</p>
          </>
        )}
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
            {goal != null && !yAxis.goalInView && lastTrend && (
              <span className="chart-note">Hedef {goal.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} kg {lastTrend.trend > goal ? '↓' : '↑'}</span>
            )}
            <ResponsiveContainer width="100%" height={genis ? 340 : 260}>
              <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -4 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="t"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={fmtT}
                  minTickGap={36} tickMargin={10} ticks={monthTicks}
                  stroke="var(--border)" tick={{ fill: 'var(--muted)' }}
                  fontSize={12}
                />
                <YAxis
                  domain={yAxis!.domain}
                  ticks={yAxis!.ticks}
                  allowDataOverflow
                  tickFormatter={(v: number) => formatKg(v).replace(/,0$/, '')}
                  stroke="var(--border)" tick={{ fill: 'var(--muted)' }}
                  fontSize={12}
                  width={36}
                />
                <Tooltip
                  content={({ active, payload, label }) => {
                    const p = payload?.[0]?.payload as { kg: number | null; trend: number | null } | undefined
                    if (!active || !p || p.kg == null || p.trend == null) return null
                    return (
                      <Ipucu baslik={formatDate(toDateStr(new Date(Number(label))))}>
                        <div>Ölçüm: {formatKg(p.kg)} kg</div>
                        <div>Trend: {kg1(p.trend)} kg</div>
                      </Ipucu>
                    )
                  }}
                />
                {goal != null && yAxis.goalInView && (
                  <ReferenceLine y={goal} stroke="var(--muted)" strokeWidth={1} strokeDasharray="4 4"
                    label={{ value: 'Hedef', position: 'insideTopRight', fontSize: 11, fill: 'var(--muted)' }} />
                )}
                {range === '1A' &&
                  points.map((p) => (
                    <ReferenceLine
                      key={p.date}
                      segment={[{ x: p.t, y: p.kg }, { x: p.t, y: p.trend }]}
                      stroke={goal == null ? 'var(--muted)' : (p.kg > p.trend) !== gaining ? 'var(--terra)' : 'var(--ok)'}
                      strokeWidth={1}
                      strokeOpacity={0.5}
                    />
                  ))}
                <Line name="Ölçüm" dataKey="kg" stroke="none" connectNulls={false} isAnimationActive={false}
                  dot={{ r: dotR, fill: 'var(--chart-daily)', fillOpacity: .7, stroke: 'none' }} activeDot={{ r: dotR + 2, fill: 'var(--chart-daily)', stroke: 'var(--card)', strokeWidth: 1.5 }} />
                <Line name="Trend" dataKey="trend" type="monotone" stroke="var(--chart-avg)" strokeWidth={2.5}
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
              <dt>Haftalık hız</dt>
              <dd>{rate != null ? `${signed(rate, 2)} kg/hafta` : '—'}</dd>
              {rate == null && <small className="muted">yeterli veri yok</small>}
            </div>
            {goal != null && (
              <div>
                <dt>Hedef</dt>
                <dd>{goalMain}</dd>
                {goalSub && <small className="muted">{goalSub}</small>}
              </div>
            )}
            {periodDiff != null && min != null && max != null && (
              <>
                <div><dt>Bu dönemde değişim</dt><dd>{signed(periodDiff)} kg</dd></div>
                <div><dt>En düşük / En yüksek</dt><dd>{formatKg(min)} / {formatKg(max)} kg</dd></div>
              </>
            )}
          </dl>
        )}
        {profileReady && goal == null && <p style={{ marginTop: '1rem' }}><Link to="/profil">Hedef kilo belirle</Link></p>}
      </section>

      <section className="card i-giris">
        <h2>Kilo gir</h2>
        {!weightsQ.isPending && <WeightForm key={selected} inline date={selected} initialKg={selectedRow?.kg} initialNote={selectedRow?.note} />}
        <details>
          <summary>Başka bir gün için gir</summary>
          <WeightForm />
        </details>
      </section>

      <section className="card i-orta">
        <h2>{bucketWeeks === 1 ? 'Haftalık' : '2 haftalık'} ortalamalar</h2>
        <div className="ranges">
          {([1, 2] as const).map((k) => (
            <button key={k} className={k === bucketWeeks ? 'active' : ''} onClick={() => setBucketWeeks(k)}>
              {k} hafta
            </button>
          ))}
        </div>
        {hasBucketData && (
          <div className="chart">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={bucketChart} margin={{ top: 8, right: 8, bottom: 0, left: -4 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="start"
                  tickFormatter={(v: string) => parseDate(v).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}
                  interval="preserveStartEnd"
                  minTickGap={24} tickMargin={10}
                  stroke="var(--border)" tick={{ fill: 'var(--muted)' }}
                  fontSize={12}
                />
                <YAxis
                  domain={[(m: number) => Math.floor(m - 0.5), (m: number) => Math.ceil(m + 0.5)]}
                  allowDecimals={false}
                  tickFormatter={(v: number) => String(v)}
                  stroke="var(--border)" tick={{ fill: 'var(--muted)' }}
                  fontSize={12}
                  width={36}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    const b = payload?.[0]?.payload as (typeof bucketChart)[number] | undefined
                    const v = b ? b.avg ?? (b.partial ? b.cur : null) : null
                    if (!active || !b || v == null) return null
                    return (
                      <Ipucu baslik={weekLabel(b.start) + (b.partial ? ' (devam ediyor)' : '')}>
                        <div>Ortalama: {kg1(v)} kg</div>
                        <div>Önceki döneme göre: {b.diff != null ? `${signed(b.diff)} kg` : '—'}</div>
                        <div>{b.n} ölçüm</div>
                      </Ipucu>
                    )
                  }}
                />
                <Line dataKey="avg" type="monotone" stroke="var(--chart-avg)" strokeWidth={2.5} connectNulls={false} isAnimationActive={false}
                  dot={{ r: 3.5, fill: 'var(--chart-avg)', fillOpacity: 1, stroke: 'none' }} activeDot={{ r: 5, fill: 'var(--chart-avg)', stroke: 'var(--card)', strokeWidth: 1.5 }} />
                <Line dataKey="cur" type="monotone" stroke="var(--chart-avg)" strokeWidth={2.5} strokeOpacity={0.45} strokeDasharray="4 4" connectNulls={false} isAnimationActive={false}
                  dot={(p: { cx?: number; cy?: number; payload?: { partial: boolean }; index?: number }) =>
                    p.payload?.partial && p.cx != null && p.cy != null
                      ? <circle key={p.index} cx={p.cx} cy={p.cy} r={3.5} fill="var(--chart-avg)" fillOpacity={0.45} />
                      : <g key={p.index} />}
                  activeDot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        <ul className="list">
          {(showAllWeeks ? weeks : weeks.slice(0, WEEKS_SHOWN)).map((w) => (
            <li key={w.start}>
              <span>
                {weekLabel(w.start)}
                <small className="alt">{w.n} ölçüm</small>
              </span>
              <span>{kg1(w.avg)} kg <small className="muted">{w.diff != null ? signed(w.diff) : '—'}</small></span>
            </li>
          ))}
          {weeks.length === 0 && <li className="muted">Henüz kayıt yok.</li>}
        </ul>
        {weeks.length > WEEKS_SHOWN && !showAllWeeks && <button className="small" onClick={() => setShowAllWeeks(true)}>Tümünü göster</button>}
      </section>

      <section className="card i-kayit">
        <h2>Kayıtlar</h2>
        <ul className="list">
          {[...rows].reverse().slice(0, showAllRows ? undefined : ROWS_SHOWN).map((r) => (
            <li key={r.id}>
              <span>
                {formatKg(r.kg)} kg
                <small className="alt">{formatDate(r.date)}{r.note && ` · ${r.note}`}</small>
              </span>
              <button className="small danger" onClick={() => remove(r)}>Sil</button>
            </li>
          ))}
          {rows.length === 0 && <li className="muted">Henüz kayıt yok.</li>}
        </ul>
        {rows.length > ROWS_SHOWN && !showAllRows && <button className="small" onClick={() => setShowAllRows(true)}>Tümünü göster ({rows.length})</button>}
      </section>
    </>
  )
}
