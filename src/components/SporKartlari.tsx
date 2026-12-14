// Spor sayfası kartları: yük ve form, yoğunluk dağılımı, DSÖ, koşu tahmini ve sınırı.
import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDate, parseDate } from '../date'
import { fmt } from '../format'
import type { Activity } from '../strava'
import { fmtClock, formLabel, intensityWeekly, loadSeries, runLimit, runPredictions, whoWeek } from '../sport'

const tipStyle = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)', padding: '.5rem .7rem', fontSize: '.85rem' }
const note = { margin: '.5rem 0 0', fontSize: '.8rem' } as const

// Yük ve form: tüm aktiviteler üzerinden; grafik seçili aralıktadır.
export function LoadCard({ acts, start }: { acts: Activity[]; start: string | null }) {
  const { days, skipped } = useMemo(() => loadSeries(acts), [acts])
  if (!days.length) return null
  const t = days[days.length - 1]
  const yCtl = days.length > 1 ? days[days.length - 2].ctl : 0 // form dünkü değerlerden; oran için dünkü CTL
  const label = formLabel(t.form, yCtl)
  const data = days.filter((x) => !start || x.d >= start)
  const fmtD = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
  return (
    <section className="card">
      <h2 style={{ fontSize: '1rem' }}>Yük ve form</h2>
      <dl className="stats" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        <div><dt>Kondisyon</dt><dd>{fmt(t.ctl, 0)}</dd></div>
        <div><dt>Yorgunluk</dt><dd>{fmt(t.atl, 0)}</dd></div>
        <div><dt>Form</dt><dd>{fmt(t.form, 0)}</dd></div>
      </dl>
      <p style={{ margin: '.5rem 0 0' }}>{label ?? <span className="muted">Henüz yeterli veri yok</span>}</p>
      {data.length > 1 && (
        <>
          <div className="legend">
            <span><i className="dot" style={{ background: 'var(--chart-avg)' }} />Kondisyon</span>
            <span><i className="dot" />Yorgunluk</span>
          </div>
          <div className="chart">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="d" tickFormatter={fmtD} minTickGap={28} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} />
                <YAxis tickFormatter={(v: number) => fmt(v, 0)} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} width={40} />
                <Tooltip
                  content={({ active, payload }) => {
                    const p = payload?.[0]?.payload as typeof t | undefined
                    if (!active || !p) return null
                    return (
                      <div style={tipStyle}>
                        <div style={{ marginBottom: 2 }}>{formatDate(p.d)}</div>
                        <div>Kondisyon {fmt(p.ctl, 0)} · Yorgunluk {fmt(p.atl, 0)}</div>
                        <div>Form {fmt(p.form, 0)}</div>
                      </div>
                    )
                  }}
                />
                <Line dataKey="ctl" stroke="var(--chart-avg)" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line dataKey="atl" stroke="var(--chart-daily)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
      {skipped > 0 && <p className="muted" style={note}>{skipped.toLocaleString('tr-TR')} aktivite nabız verisi olmadığı için hesaba girmedi.</p>}
      <details>
        <summary>Bu nasıl hesaplanıyor?</summary>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          Yük = bölgedeki dakika × bölge numarası (Edwards TRIMP). Yorgunluk 7, kondisyon 42 günlük üstel ortalamadır; form = dünkü kondisyon − dünkü yorgunluk.
          Banister modeli (1975) yük ile kondisyon/yorgunluk ilişkisini tanımlar; kişisel tahmin gücü sınırlıdır ve nabız bölgelerinin doğru ayarlanmasına bağlıdır.
          Garmin benzer bir yaklaşımı EPOC tabanlı yükle kullanır. Bilgi amaçlıdır.
        </p>
      </details>
    </section>
  )
}

// Yoğunluk dağılımı: düşük (Z1–Z2), orta/eşik (Z3), yüksek (Z4–Z5). rows: seçili aralık/türdeki aktiviteler.
const INT_COLORS = { low: 'var(--zone-2)', mid: 'var(--zone-3)', high: 'var(--zone-4)' }

export function IntensityChart({ rows, fmtW }: { rows: Activity[]; fmtW: (w: string) => string }) {
  const weeks = useMemo(() => intensityWeekly(rows), [rows])
  if (!weeks.length) return null
  const sum = weeks.reduce((s, x) => ({ low: s.low + x.low, mid: s.mid + x.mid, high: s.high + x.high }), { low: 0, mid: 0, high: 0 })
  const total = sum.low + sum.mid + sum.high
  if (total <= 0) return null
  const pct = { low: (sum.low / total) * 100, mid: (sum.mid / total) * 100, high: (sum.high / total) * 100 }
  const data = weeks.map((x) => {
    const t = x.low + x.mid + x.high || 1
    return { w: x.w, low: (x.low / t) * 100, mid: (x.mid / t) * 100, high: (x.high / t) * 100 }
  })
  return (
    <>
      <h2 style={{ fontSize: '1rem', marginTop: '1rem' }}>Yoğunluk dağılımı</h2>
      <p style={{ margin: '0 0 .5rem', fontSize: '.9rem' }}>
        Düşük %{fmt(pct.low, 0)} · Eşik %{fmt(pct.mid, 0)} · Yüksek %{fmt(pct.high, 0)}
      </p>
      {weeks.length < 3 ? (
        <div style={{ display: 'flex', height: 14, borderRadius: 99, overflow: 'hidden' }}>
          <div style={{ width: `${pct.low}%`, background: INT_COLORS.low }} />
          <div style={{ width: `${pct.mid}%`, background: INT_COLORS.mid }} />
          <div style={{ width: `${pct.high}%`, background: INT_COLORS.high }} />
        </div>
      ) : (
        <div className="chart">
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="w" tickFormatter={fmtW} minTickGap={28} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} />
              <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v: number) => `%${v}`} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} width={44} />
              <Tooltip
                cursor={{ fill: 'var(--accent-soft)' }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (typeof data)[number] | undefined
                  if (!active || !p) return null
                  return (
                    <div style={tipStyle}>
                      <div style={{ marginBottom: 2 }}>{formatDate(p.w)} haftası</div>
                      <div>Düşük %{fmt(p.low, 0)} · Eşik %{fmt(p.mid, 0)} · Yüksek %{fmt(p.high, 0)}</div>
                    </div>
                  )
                }}
              />
              <Bar dataKey="low" stackId="a" fill={INT_COLORS.low} isAnimationActive={false} />
              <Bar dataKey="mid" stackId="a" fill={INT_COLORS.mid} isAnimationActive={false} />
              <Bar dataKey="high" stackId="a" fill={INT_COLORS.high} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="muted" style={note}>
        Dayanıklılıkta zamanın çoğunun (~%75–80) düşük yoğunlukta geçmesi önerilir (Seiler 2010; Stöggl &amp; Sperlich 2014).
      </p>
    </>
  )
}

export function WhoCard({ acts }: { acts: Activity[] }) {
  const w = useMemo(() => whoWeek(acts), [acts])
  const pct = Math.min(100, (w.minutes / 150) * 100)
  return (
    <section className="card">
      <h2 style={{ fontSize: '1rem' }}>DSÖ önerisi · bu hafta</h2>
      <p style={{ margin: 0 }}>
        Orta yoğunluk eşdeğeri: {fmt(w.minutes, 0)} dk <span className="muted">/ hedef 150–300 dk</span>
      </p>
      <div className="progress"><div className="fill" style={{ width: `${pct}%` }} /></div>
      <p style={{ margin: 0 }}>
        Kuvvet günü: {w.strengthDays} <span className="muted">/ hedef en az 2</span>
      </p>
      <p className="muted" style={note}>
        DSÖ 2020: haftada 150–300 dk orta ya da 75–150 dk yüksek yoğunluk + en az 2 gün kas güçlendirme. Nabız bölgelerinden yaklaşık hesap.
      </p>
    </section>
  )
}

export function RunCards({ acts }: { acts: Activity[] }) {
  const preds = useMemo(() => runPredictions(acts), [acts])
  const lim = useMemo(() => runLimit(acts), [acts])
  const shown = preds.filter((p) => p.s != null)
  if (!shown.length && !lim) return null
  return (
    <>
      {shown.length > 0 && (
        <section className="card">
          <h2 style={{ fontSize: '1rem' }}>Koşu tahmini</h2>
          <ul className="list">
            {shown.map((p) => {
              const d = p.prev != null ? Math.round(p.prev - p.s!) : null
              return (
                <li key={p.label}>
                  <strong>{p.label}: {fmtClock(p.s!)}</strong>
                  {d != null && Math.abs(d) >= 1 && (
                    <small className="muted">önceki döneme göre {fmtClock(Math.abs(d))} {d > 0 ? 'iyileşti' : 'geriledi'}</small>
                  )}
                </li>
              )
            })}
          </ul>
          <p className="muted" style={note}>
            Son 6 haftadaki ≥3 km koşulardan, antrenman koşularının ortalama temposundan hesaplanır; yarış eforu olmadığı için gerçek yarış süren daha iyi olabilir. Riegel (1981).
          </p>
        </section>
      )}
      {lim && (
        <section className="card">
          <h2 style={{ fontSize: '1rem' }}>Koşu yükü sınırı</h2>
          <p style={{ margin: 0 }}>Bir sonraki koşunu en fazla <strong>{fmt(lim.limitKm, 1)} km</strong> tut.</p>
          <p className="muted" style={note}>
            Son 30 günün en uzun koşusu {fmt(lim.longestKm, 1)} km. Tek koşuda, son 30 günün en uzun koşusunu %10'dan fazla aşmak sakatlık riskini artırıyor (Frandsen ve ark. 2025, BJSM, 5200+ koşucu).
          </p>
          <p style={{ margin: '.5rem 0 0', fontSize: '.9rem' }}>
            Bu hafta {fmt(lim.weekKm, 1)} km · son 4 tam hafta ortalaması {fmt(lim.avgKm, 1)} km
          </p>
          {lim.over && (
            <p className="muted" style={note}>
              Bu hafta ortalamanın %30'undan fazla üstünde; haftalık yükü ani artırmak sakatlık riskini yükseltebilir (Nielsen 2014).
            </p>
          )}
        </section>
      )}
    </>
  )
}
