// Spor sayfası kartları: yük ve form, yoğunluk dağılımı, DSÖ, koşu tahmini ve sınırı.
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useKneePain } from '../data/habits'
import { usePusula } from '../data/checkin'
import { formatDate, parseDate, todayStr } from '../date'
import { fmt } from '../format'
import type { Activity } from '../strava'
import type { ReturnPlan } from '../sport'
import { FORM_HINT, FREQ_NOTE, defaultFreq, fmtClock, fmtKmRange, formLabel, goalReadiness, intensityWeekly, loadSeries, nextWorkout, runLimit, runMinutes, runPredictions, runRecency, returnPlan, runTrend, runTrendSeries, whoWeek } from '../sport'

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
        <div><dt>Kondisyon</dt><dd>{fmt(t.ctl, 0)}</dd><small className="muted">son ~6 haftada biriken antrenman yükü; antrenman yoksa her gün ~%2,4 azalır</small></div>
        <div><dt>Yorgunluk</dt><dd>{fmt(t.atl, 0)}</dd><small className="muted">son ~1 haftanın yükü</small></div>
        <div><dt>Form</dt><dd>{fmt(t.form, 0)}</dd><small className="muted">kondisyon − yorgunluk; artıysa dinç</small></div>
      </dl>
      <p style={{ margin: '.5rem 0 0' }}>{label ?? <span className="muted">Henüz yeterli veri yok</span>}</p>
      {label && FORM_HINT[label] && <p className="muted" style={{ margin: 0, fontSize: '.8rem' }}>{FORM_HINT[label]}</p>}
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
      <p className="muted" style={{ margin: '-.25rem 0 .5rem', fontSize: '.8rem' }}>
        Düşük: rahat konuşabildiğin tempo (Z1–Z2) · Eşik: kısa cümlelerle konuşabildiğin, zorlayan ama sürdürülebilir tempo (Z3) · Yüksek: konuşamadığın, uzun sürdüremediğin tempo (Z4–Z5)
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
      <p className="muted" style={{ margin: '-.25rem 0 .5rem', fontSize: '.8rem' }}>Dünya Sağlık Örgütü'nün yetişkinler için haftalık hareket önerisi</p>
      <p style={{ margin: 0 }}>
        Orta yoğunluk eşdeğeri: {fmt(w.minutes, 0)} dk <span className="muted">/ hedef 150–300 dk</span>
      </p>
      <p className="muted" style={{ margin: 0, fontSize: '.8rem' }}>yüksek yoğunluklu dakikalar iki kat sayılır</p>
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
  const shown = preds.filter((p) => p.s != null)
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
      <RunLoadCard acts={acts} />
    </>
  )
}

function RunLoadCard({ acts }: { acts: Activity[] }) {
  const lim = useMemo(() => runLimit(acts), [acts])
  const rec = useMemo(() => runRecency(acts), [acts])
  const today = todayStr()
  // Aktif = günü gelmiş ve tiklenmemiş not (Gün sayfasındaki "Not ya da yapılacak").
  const painQ = useKneePain(today)
  const pains = painQ.data?.active ?? []
  // Plan sürerken de sınır gizli: 3. kısa koşudan sonra eski uzun koşu yüksek sınırı geri getirmesin.
  const inPlan = useMemo(() => returnPlan(acts, 1) != null, [acts])
  const clearedOn = painQ.data?.clearedOn ?? null
  const habitKm = useMemo(() => runTrend(acts, 3, clearedOn)?.habitKm ?? null, [acts, clearedOn])
  if (!rec) return null
  return (
    <section className="card">
      <h2 style={{ fontSize: '1rem' }}>Koşu yükü sınırı</h2>
      {pains.length > 0 && (
        <div role="alert" style={{ margin: '0 0 .75rem', paddingLeft: '.7rem', borderLeft: '3px solid var(--warn)' }}>
          <strong style={{ color: 'var(--warn)' }}>Aktif diz ağrısı notun var</strong>
          {pains.map((r) => <div key={r.id} style={{ fontSize: '.9rem' }}>“{r.text}” <span className="muted">· {formatDate(r.date)}</span></div>)}
          <small className="muted">Ağrı sürerken buradaki hesap geçerli değil. Geçtiyse notu Gün sayfasında tikle, uyarı kalkar.</small>
        </div>
      )}
      {painQ.error && <p className="error">Diz ağrısı notu kontrol edilemedi.</p>}
      {inPlan || !lim ? (
        <p style={{ margin: 0 }}>Koşuya dönüş dönemi: kısa ve kolay başla, 30 günlük sınır şu an geçerli bir referans değil.</p>
      ) : habitKm != null && lim.longestKm > habitKm * 1.2 ? (
        <p style={{ margin: 0 }}>Son 30 günün en uzun koşusu ({fmt(lim.longestKm, 1)} km) alıştığın mesafenin ({fmt(habitKm, 1)} km) çok üstünde; sınır olarak kullanma, yukarıdaki öneriye uy.</p>
      ) : (
        <>
          <p style={{ margin: 0 }}><strong>{fmt(lim.limitKm, 1)} km</strong> üstünde risk artıyor, bu bir hedef değil.</p>
          <p className="muted" style={note}>
            Son 30 günün en uzun koşusu {fmt(lim.longestKm, 1)} km. Tek koşuda, son 30 günün en uzun koşusunu %10'dan fazla aşmak sakatlık riskini artırıyor (Frandsen ve ark. 2025, BJSM, 5200+ koşucu). Daha küçük artışlar da risk taşıyabilir.
          </p>
        </>
      )}
      <p style={{ margin: '.5rem 0 0', fontSize: '.9rem' }}>
        Son koşu: {formatDate(rec.lastDate)} · {rec.gapDays <= 0 ? 'bugün' : `${rec.gapDays} gün önce`} · son 4 haftada {rec.runs28} koşu
      </p>
      {lim && (
        <p style={{ margin: '.25rem 0 0', fontSize: '.9rem' }}>
          Bu hafta {fmt(lim.weekKm, 1)} km · son 4 tam hafta ortalaması {fmt(lim.avgKm, 1)} km
        </p>
      )}
    </section>
  )
}

export function ReadinessCard({ acts }: { acts: Activity[] }) {
  const r = useMemo(() => goalReadiness(acts), [acts])
  if (!r) return null
  const { m, goals } = r
  return (
    <section className="card">
      <h2 style={{ fontSize: '1rem' }}>Hedefe hazırlık</h2>
      <p className="muted" style={{ margin: '-.25rem 0 .5rem', fontSize: '.8rem' }}>Bu koşuları rahat bitirmeye ne kadar hazırsın</p>
      {m.paused && (
        <>
          <p style={{ margin: '0 0 .25rem' }}><strong>Antrenmana hazır değilsin</strong> <span className="muted">· son koşu {m.gapDays} gün önce</span></p>
          <p className="muted" style={{ margin: '0 0 .5rem', fontSize: '.8rem' }}>2 haftadan uzun aralardan sonra en uzun koşu sayılmaz ve süreler sıfırdan hesaplanır.</p>
        </>
      )}
      <dl className="stats" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        <div><dt>Haftalık km</dt><dd>{fmt(m.weeklyKm, 1)} km</dd><small className="muted">son 2 ve 4 haftanın düşük olanı; tendon, diz ve kemiklerin alıştığı yük</small></div>
        <div><dt>En uzun koşu</dt><dd>{fmt(m.longestKm, 1)} km</dd><small className="muted">son 6 hafta; 2 haftadan uzun arada sayılmaz</small></div>
        <div><dt>Haftalık tırmanış</dt><dd>{fmt(m.weeklyVert, 0)} m</dd><small className="muted">son 2 ve 4 haftanın düşük olanı; trail için yokuş ve iniş alışkanlığı</small></div>
      </dl>
      <ul className="list">
        {goals.map((g) => (
          <li key={g.label}>
            <strong>{g.label}: {g.weeks === 0 ? 'hazır' : `~${g.weeks} hafta`}</strong>
            <div className="progress"><div className="fill" style={{ width: `${g.pct * 100}%` }} /></div>
            {g.limiter && <small className="muted">sınırlayan: {g.limiter}</small>}
          </li>
        ))}
      </ul>
      <p className="muted" style={note}>
        Rahat bitirmek için kaba antrenör kuralları (10 km: haftada 15 km, en uzun 8 km; yarı maraton: haftada 30 km, en uzun 16 km; trail ayrıca haftada 500 m tırmanış). Hazırlık en zayıf bileşendir, ortalama değil. Süre, haftalık km'yi en fazla %10 (en az 3 km), uzun koşuyu haftada 1,5 km, tırmanışı %15 (en az 50 m) artırarak tahmin edilir. Amatör varsayımıyla alt sınırdan hesaplanır. Tahmindir; ağrıyı ve sakatlığı ölçemez.
      </p>
    </section>
  )
}

// Koşu trendi (alışılmış mesafe) ve düzenli haftalarla açılan uzun koşu tavanı.
function RunTrendNote({ acts, freq, clearedOn }: { acts: Activity[]; freq: number; clearedOn: string | null }) {
  const r = useMemo(() => runTrend(acts, freq, clearedOn), [acts, freq, clearedOn])
  if (!r) return null
  return (
    <div style={{ marginTop: '.75rem' }}>
      <p style={{ margin: 0 }}><strong>Alıştığın mesafe: {fmt(r.habitKm, 1)} km</strong>{r.capKm != null && <span className="muted"> · tavan {r.capKm.toLocaleString('tr-TR')} km ({r.weeks} düzenli hafta)</span>}</p>
      {r.ego != null && <p style={{ margin: '.25rem 0 0' }}>Son koşun {fmt(r.ego, 1)} km. Nefesin yetmiş olabilir ama bacakların buna henüz alışmadı; trend çok az arttı.</p>}
      <p className="muted" style={{ margin: '.25rem 0 0', fontSize: '.8rem' }}>Ana kilo gibi bir trend: öneriye uyan koşularla artar, tek uzun koşuyla sıçramaz, düzenli koşmazsan düşer.</p>
      <details>
        <summary>Bu nasıl hesaplanıyor?</summary>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          Önerilen sınırı %10'dan fazla aşan koşu, farkın yalnızca onda biri kadar sayılır; o mesafeyi son 4 haftada en az {freq <= 1 ? 4 : 6} kez ağrısız koştuysan trend yavaş yavaş oraya yükselir. 10 gün boyunca trendin %80'ine varan koşu yoksa trend her gün %2 düşer. Tavan düzenli haftalarla açılır (haftada en az {r.need} koşu): 3 haftada 10 km, 4 haftada 12 km, 5 haftada 15 km. 2 haftadan uzun ara ikisini de baştan başlatır. Bu sayılar varsayımdır, kanıtlanmış eşik değildir.
        </p>
      </details>
    </div>
  )
}

// Kilo grafiği gibi: koşular nokta, alışılmış mesafe çizgi (son 90 gün).
function RunTrendChart({ acts, freq, clearedOn }: { acts: Activity[]; freq: number; clearedOn: string | null }) {
  const data = useMemo(() => runTrendSeries(acts, freq, clearedOn), [acts, freq, clearedOn])
  if (data.filter((x) => x.km != null).length < 2) return null
  const fmtD = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
  return (
    <section className="card">
      <h2 style={{ fontSize: '1rem' }}>Koşu trendi</h2>
      <div className="legend">
        <span><i className="dot" style={{ background: 'var(--chart-avg)' }} />Alıştığın mesafe</span>
        <span><i className="dot" />Koşuların</span>
      </div>
      <div className="chart">
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="d" tickFormatter={fmtD} minTickGap={28} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} />
            <YAxis domain={[0, 'auto']} tickFormatter={(v: number) => fmt(v, 0)} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} width={40} />
            <Tooltip
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined
                if (!active || !p) return null
                return (
                  <div style={tipStyle}>
                    <div style={{ marginBottom: 2 }}>{formatDate(p.d)}</div>
                    {p.km != null && <div>Koşu {fmt(p.km, 1)} km</div>}
                    {p.habit != null && <div>Alıştığın mesafe {fmt(p.habit, 1)} km</div>}
                  </div>
                )
              }}
            />
            <Line dataKey="km" stroke="none" dot={{ r: 3, fill: 'var(--chart-daily)', stroke: 'none' }} isAnimationActive={false} />
            <Line dataKey="habit" stroke="var(--chart-avg)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="muted" style={note}>Son 90 gün, km. Kısa kolay koşular çizgiyi düşürmez; 2 haftadan uzun arada çizgi kesilir ve baştan başlar.</p>
    </section>
  )
}

function ReturnPlanView({ plan, freq, minutes }: { plan: ReturnPlan; freq: number; minutes: string | null }) {
  const [next, ...rest] = plan.steps
  const isToday = next.date === todayStr()
  return (
    <>
      <p style={{ margin: '.75rem 0 0' }}>
        <strong>{plan.started ? 'Sıradaki dönüş koşusu' : 'İlk dönüş koşusu'}: {fmtKmRange(next.fromKm, next.km)}</strong>{minutes && ` · ${minutes}`}
        {' · '}{isToday ? 'bugün koş' : `bugün dinlen, en erken ${formatDate(next.date)}`}
      </p>
      <p style={{ margin: '.25rem 0 0' }}>
        {plan.walkRun ? 'Kolay tempo (Z1–Z2), konuşabilecek kadar rahat. Uzun aradan sonra yürüyüş araları vermen normal.' : 'Kolay tempo (Z1–Z2), konuşabilecek kadar rahat. Zorlanırsan yürüyüş-koşu yap.'}
      </p>
      <p className="muted" style={note}>
        {plan.held
          ? 'Diz ağrısı notunu yeni kapattın; bu koşuda mesafe artmıyor.'
          : plan.ego != null
            ? 'Son koşun önerinin çok üstündeydi: bir gün fazla dinlen, sıradaki kısa.'
          : plan.started
            ? 'Alıştığın mesafeden en fazla yarım km (5 km üstünde %10) fazla.'
            : plan.gapDays > 14 ? `Son koşun ${plan.gapDays} gün önceydi.` : `Son 4 haftada yalnızca ${plan.runs28} koşu var.`}
      </p>
      {rest.length > 0 && (
        <>
          <p style={{ margin: '.75rem 0 0', fontSize: '.9rem' }}>Sonrası</p>
          <ul className="list">
            {rest.map((s) => <li key={s.date}><span className="muted">{formatDate(s.date)}</span><span>{fmtKmRange(s.fromKm, s.km)}</span></li>)}
          </ul>
        </>
      )}
      <p className="muted" style={note}>
        Hedef {fmt(plan.targetKm, 1)} km ({plan.baseKnown ? 'aradan önceki 8 haftanın ortanca koşusu, en az 6 km' : 'önceki 8 haftada 3\'ten az koşu olduğu için varsayılan'}), yaklaşık {plan.left} koşu. Ulaşınca normal öneriler döner.
        {freq > 3 && ' Dönüş planında haftada en fazla 3 koşu var.'}
      </p>
      <details>
        <summary>Bu nasıl hesaplanıyor?</summary>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          İlk koşu 4–5 km. Sonra üst sınır her koşuda yarım km (5 km üstünde %10) artar; beklenenden kısa koşarsan artış oradan sürer. Koşular arasında en az 1 boş gün bırakılır. Plan gerçek koşularına göre yenilenir; 14 günden uzun arada baştan kurulur. Başlangıç mesafesi ve artış adımı varsayımdır, kanıtlanmış eşik değildir. Ağrın varsa plandan bağımsız olarak koşma.
        </p>
      </details>
    </>
  )
}

const FREQ_KEY = 'spor_haftalik_kosu'

// Sıradaki antrenman: sıralı kurallar, ilk tutan belirler; nedeni her zaman yazılır.
export function NextWorkoutCard({ acts }: { acts: Activity[] }) {
  const [freq, setFreq] = useState(() => {
    const v = Number(localStorage.getItem(FREQ_KEY))
    return v >= 1 && v <= 4 ? v : defaultFreq(acts)
  })
  const painQ = useKneePain(todayStr())
  const clearedOn = painQ.data?.clearedOn ?? null
  const plan = useMemo(() => returnPlan(acts, freq, clearedOn), [acts, freq, clearedOn])
  const { run } = usePusula(todayStr())
  const w = useMemo(() => nextWorkout(acts, freq, run === 'easy' || run === 'easyOrRest' ? run : 'normal', clearedOn), [acts, freq, run, clearedOn])
  if (!w || painQ.isPending) return null
  const pain = (painQ.data?.active.length ?? 0) > 0
  return (
    <>
    <section className="card">
      <h2 style={{ fontSize: '1rem' }}>Sıradaki antrenman</h2>
      <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', flexWrap: 'wrap' }}>
        <span className="muted">Haftada kaç gün koşacaksın?</span>
        {[1, 2, 3, 4].map((n) => (
          <button key={n} type="button" className={n === freq ? 'small primary' : 'small'} onClick={() => { setFreq(n); localStorage.setItem(FREQ_KEY, String(n)) }}>{n}</button>
        ))}
      </div>
      {painQ.error && <p className="error">Diz ağrısı notu kontrol edilemedi.</p>}
      {pain ? (
        <>
          <p style={{ margin: '.75rem 0 0' }}><strong>Koşu önerisi durduruldu</strong></p>
          <p style={{ margin: '.25rem 0 0' }}>Aktif diz ağrısı notun var. Ağrı sürüyor ya da artıyorsa hekime veya fizyoterapiste danış.</p>
          <p className="muted" style={note}>Geçtiyse notu Gün sayfasında tikle, öneri geri gelir.</p>
        </>
      ) : run === 'stop' ? (
        <>
          <p style={{ margin: '.75rem 0 0' }}><strong>Koşu önerisi durduruldu</strong></p>
          <p style={{ margin: '.25rem 0 0' }}>Bugün keskin ya da eklemde ağrı işaretledin; sürerse hekime ya da fizyoterapiste danış.</p>
        </>
      ) : run === 'rest' ? (
        <>
          <p style={{ margin: '.75rem 0 0' }}><strong>Bugün dinlen</strong></p>
          <p style={{ margin: '.25rem 0 0' }}>Kas yorgunluğu çok ağır; koşu yerine dinlenme ya da hafif yürüyüş.</p>
        </>
      ) : plan ? (
        <>
          <ReturnPlanView plan={plan} freq={freq} minutes={runMinutes(acts, plan.steps[0].fromKm, plan.steps[0].km)} />
          <RunTrendNote acts={acts} freq={freq} clearedOn={clearedOn} />
          {run === 'easyOrRest' && <p className="muted" style={note}>Bugün istersen dinlen.</p>}
        </>
      ) : (
        <>
          <p className="muted" style={note}>{FREQ_NOTE[freq]}</p>
          <p style={{ margin: '.75rem 0 0' }}><strong>{w.title}</strong></p>
          <p style={{ margin: '.25rem 0 0' }}>{w.detail}</p>
          <p className="muted" style={note}>{w.why}</p>
          <RunTrendNote acts={acts} freq={freq} clearedOn={clearedOn} />
          <p className="muted" style={note}>
            Kurallar sırayla kontrol edilir, ilk tutan öneriyi belirler: dönüş planı → haftalık hedef doldu mu → sert günden sonra kolay gün → kas yorgunluğu → önerinin çok üstünde koşu, yeni dönüş ya da 4'ten az düzenli hafta: kademeli kolay koşu → boş gün → haftalık plan. Ağrın varsa öneriden bağımsız olarak koşma. Nabız aralıkları Strava'daki bölgelerinden.
          </p>
        </>
      )}
    </section>
    <RunTrendChart acts={acts} freq={freq} clearedOn={clearedOn} />
    </>
  )
}
