// Spor sayfası kartları: yük ve form, yoğunluk dağılımı, DSÖ, koşu tahmini ve sınırı.
import { useMemo, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useKneePain } from '../data/habits'
import { usePusula } from '../data/checkin'
import { formatDate, parseDate, todayStr, weekStart } from '../date'
import Ipucu from './Ipucu'
import { fmt, fmtDuration } from '../format'
import { activityDate, type Activity } from '../strava'
import type { ReturnPlan } from '../sport'
import { kosuyaAlismayan, kuvvetGunleri, nabizsizSayisi, vucutHaritasi } from '../vucutHaritasi'
import { secimOku } from './VucutHaritasi'
import { ALL_RUN_TYPES, FORM_HINT, RAHAT_TRAINER, FREQ_NOTE, defaultFreq, fmtClock, fmtKmRange, formLabel, goalReadiness, intensityWeekly, loadSeries, nabizEksik, nextWorkout, runLimit, runMinutes, runPredictions, runRecency, returnPlan, runTrend, runTrendSeries, whoWeek } from '../sport'

const note = { margin: '.5rem 0 0', fontSize: '.8rem' } as const

// Yük ve form: tüm aktiviteler üzerinden; grafik seçili aralıktadır.
export function LoadCard({ acts, start, donus }: { acts: Activity[]; start: string | null; donus: boolean }) {
  const { days } = useMemo(() => loadSeries(acts), [acts])
  const nabizsiz = useMemo(() => nabizsizSayisi(acts, todayStr()), [acts])
  if (!days.length) return null
  const t = days[days.length - 1]
  const yCtl = days.length > 1 ? days[days.length - 2].ctl : 0 // form dünkü değerlerden; oran için dünkü CTL
  const eksik = nabizEksik(acts)
  const label = eksik ? null : formLabel(t.form, yCtl)
  const data = days.filter((x) => !start || x.d >= start)
  const fmtD = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
  return (
    <section className="card">
      <h2>Genel yük</h2>
      <p className="muted altbaslik">Bütün sporların kalbe bindirdiği yük</p>
      <p className="buyuk">{label ?? <span className="muted">{eksik ? 'Yükün yönü belli değil' : 'Henüz yeterli veri yok'}</span>}</p>
      {label && FORM_HINT[label] && <p className="muted" style={{ margin: 0, fontSize: '.85rem' }}>{FORM_HINT[label]}</p>}
      {eksik && <p className="muted" style={{ margin: 0, fontSize: '.85rem' }}>Son haftalarda sürenin dörtte birinden fazlasında nabız kaydı yok; aşağıdaki sayılar olduğundan düşük.</p>}
      {donus && <p style={{ margin: '.5rem 0 0', fontSize: '.9rem' }}>Koşuya dönüş dönemindesin: koşu mesafeni bu kart değil, dönüş planı belirler.</p>}
      <dl className="olculer">
        <div><dt>Kondisyon</dt><dd>{fmt(t.ctl, 0)}</dd><small>son 6 haftanın birikimi</small></div>
        <div><dt>Yorgunluk</dt><dd>{fmt(t.atl, 0)}</dd><small>son 1 haftanın yükü</small></div>
        <div><dt>Form</dt><dd>{fmt(t.form, 0)}</dd><small>kondisyon − yorgunluk</small></div>
      </dl>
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
                      <Ipucu baslik={`${formatDate(p.d)}`}>
                        <div>Kondisyon {fmt(p.ctl, 0)} · Yorgunluk {fmt(p.atl, 0)}</div>
                        <div>Form {fmt(p.form, 0)}</div>
                      </Ipucu>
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
      {nabizsiz > 0 && <p className="muted" style={note}>Son 6 haftada {nabizsiz.toLocaleString('tr-TR')} aktivitenin nabzı yok; hesaba girmediler.</p>}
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

// haftalar: verilirse eksen bu haftaları çizer (nabızsız hafta boş kalır); üstündeki hacim grafiğiyle sütunlar hizalanır.
export function IntensityChart({ rows, fmtW, haftalar }: { rows: Activity[]; fmtW: (w: string) => string; haftalar?: string[] }) {
  const weeks = useMemo(() => intensityWeekly(rows), [rows])
  if (!weeks.length) return null
  const sum = weeks.reduce((s, x) => ({ low: s.low + x.low, mid: s.mid + x.mid, high: s.high + x.high }), { low: 0, mid: 0, high: 0 })
  const total = sum.low + sum.mid + sum.high
  if (total <= 0) return null
  const pct = { low: (sum.low / total) * 100, mid: (sum.mid / total) * 100, high: (sum.high / total) * 100 }
  const cizilen = haftalar ? haftalar.map((w) => weeks.find((x) => x.w === w) ?? { w, low: 0, mid: 0, high: 0 }) : weeks
  const data = cizilen.map((x) => {
    const t = x.low + x.mid + x.high || 1
    return { w: x.w, low: (x.low / t) * 100, mid: (x.mid / t) * 100, high: (x.high / t) * 100 }
  })
  return (
    <>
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
            <BarChart data={data} syncId={haftalar && 'hafta'} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="w" tickFormatter={fmtW} minTickGap={28} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} />
              <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v: number) => `%${v}`} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} width={haftalar ? 56 : 44} />
              <Tooltip
                cursor={{ fill: 'var(--accent-soft)' }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (typeof data)[number] | undefined
                  if (!active || !p) return null
                  return (
                    <Ipucu baslik={`${formatDate(p.w)} haftası`}>
                      <div>{p.low + p.mid + p.high > 0 ? `Düşük %${fmt(p.low, 0)} · Eşik %${fmt(p.mid, 0)} · Yüksek %${fmt(p.high, 0)}` : 'Nabız kaydı yok'}</div>
                    </Ipucu>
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
    </>
  )
}

export function WhoCard({ acts }: { acts: Activity[] }) {
  const w = useMemo(() => whoWeek(acts), [acts])
  const pct = Math.min(100, (w.minutes / 150) * 100)
  return (
    <section className="card">
      <h2>DSÖ önerisi · bu hafta</h2>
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

export function RunCards({ acts, k }: { acts: Activity[]; k: KosuDurumu }) {
  const dur = k.pain || k.run === 'stop' // ağrı varken süre tahmini hızlanmaya iter
  const preds = useMemo(() => runPredictions(acts), [acts])
  const shown = k.plan || dur ? [] : preds.filter((p) => p.s != null) // dönüşte yalnızca kolay koşulur: tahmin yanıltır, hızlanmaya iter
  return (
    <>
      {shown.length > 0 && (
        <section className="card">
          <h2>Koşu tahmini</h2>
          <dl className="olculer">
            {shown.map((p) => <div key={p.label}><dt>{p.label}</dt><dd>{fmtClock(p.s!)}</dd></div>)}
          </dl>
          <p className="muted" style={note}>
            Son 6 haftadaki ≥3 km koşulardan, antrenman koşularının ortalama temposundan hesaplanır; yarış eforu olmadığı için gerçek yarış süren daha iyi olabilir. Riegel (1981).
          </p>
        </section>
      )}
      <RunLoadCard acts={acts} k={k} />
    </>
  )
}

function RunLoadCard({ acts, k }: { acts: Activity[]; k: KosuDurumu }) {
  const { painQ, clearedOn } = k
  const donus = k.plan != null
  const lim = useMemo(() => runLimit(acts), [acts])
  const rec = useMemo(() => runRecency(acts), [acts])
  const pains = painQ.data?.active ?? []
  const habitKm = useMemo(() => runTrend(acts, k.freq, clearedOn)?.habitKm ?? null, [acts, k.freq, clearedOn])
  if (!rec) return null
  // Dönüşte sınır, tahmin ve hazırlık geçerli değil: tek satır. Ağrı uyarısı yine de görünür.
  if (donus && !pains.length && !painQ.error) {
    return (
      <section className="card">
        <p style={{ margin: 0 }}>Koşu sınırı, süre tahmini ve hedefe hazırlık dönüş planı bitince açılır.</p>
        <p className="muted" style={note}>Son koşu {formatDate(rec.lastDate)}, son 4 haftada {rec.runs28} koşu.{lim && ` Bu hafta ${fmt(lim.weekKm, 1)} km, son 4 tam hafta ortalaması ${fmt(lim.avgKm, 1)} km.`}</p>
      </section>
    )
  }
  return (
    <section className="card">
      <h2>Koşu yükü sınırı</h2>
      {pains.length > 0 && (
        <div role="alert" style={{ margin: '0 0 .75rem', paddingLeft: '.7rem', borderLeft: '3px solid var(--warn)' }}>
          <strong style={{ color: 'var(--warn)' }}>Aktif diz ağrısı notun var</strong>
          {pains.map((r) => <div key={r.id} style={{ fontSize: '.9rem' }}>“{r.text}” <span className="muted">· {formatDate(r.date)}</span></div>)}
          <small className="muted">Ağrı sürerken buradaki hesap geçerli değil. Geçtiyse notu Gün sayfasında tikle, uyarı kalkar.</small>
        </div>
      )}
      {painQ.error && <p className="error">Diz ağrısı notu kontrol edilemedi.</p>}
      {donus || !lim ? (
        <p style={{ margin: 0 }}>Koşuya dönüş dönemi: kısa ve kolay başla, 30 günlük sınır şu an geçerli bir referans değil.</p>
      ) : habitKm != null && lim.longestKm > habitKm * 1.2 ? (
        <p style={{ margin: 0 }}>Son 30 günün en uzun koşusu ({fmt(lim.longestKm, 1)} km) alıştığın mesafenin ({fmt(habitKm, 1)} km) çok üstünde; sınır olarak kullanma, Bugün sekmesindeki öneriye uy.</p>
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

export function ReadinessCard({ acts, agri }: { acts: Activity[]; agri: boolean }) {
  const r = useMemo(() => goalReadiness(acts), [acts])
  if (!r) return null
  const { m, goals } = r
  if (agri) {
    return (
      <section className="card">
        <h2>Hedefe hazırlık</h2>
        <p style={{ margin: 0 }}>Ağrı sürerken hesaplanmaz. Geçince burada yeniden görünür.</p>
      </section>
    )
  }
  return (
    <section className="card">
      <h2>Hedefe hazırlık</h2>
      <p className="muted" style={{ margin: '-.25rem 0 .5rem', fontSize: '.8rem' }}>Bu koşuları rahat bitirmeye ne kadar hazırsın</p>
      {m.paused && (
        <>
          <p style={{ margin: '0 0 .25rem' }}><strong>Antrenmana hazır değilsin</strong> <span className="muted">· son koşu {m.gapDays} gün önce</span></p>
          <p className="muted" style={{ margin: '0 0 .5rem', fontSize: '.8rem' }}>2 haftadan uzun aralardan sonra en uzun koşu sayılmaz ve süreler sıfırdan hesaplanır.</p>
        </>
      )}
      <dl className="olculer">
        <div><dt>Haftalık</dt><dd>{fmt(m.weeklyKm, 1)}<i>km</i></dd><small>son 2 ve 4 haftanın düşük olanı</small></div>
        <div><dt>En uzun</dt><dd>{fmt(m.longestKm, 1)}<i>km</i></dd><small>son 6 hafta; uzun aradan öncesi sayılmaz</small></div>
        <div><dt>Tırmanış</dt><dd>{fmt(m.weeklyVert, 0)}<i>m</i></dd><small>haftalık, patika için</small></div>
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
function RunTrendChart({ acts, freq, clearedOn, children }: { acts: Activity[]; freq: number; clearedOn: string | null; children: ReactNode }) {
  const data = useMemo(() => runTrendSeries(acts, freq, clearedOn), [acts, freq, clearedOn])
  if (data.filter((x) => x.km != null).length < 2) return <>{children && <section className="card"><h2>Koşu trendi</h2>{children}</section>}</>
  const fmtD = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
  return (
    <section className="card">
      <h2>Koşu trendi</h2>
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
                  <Ipucu baslik={`${formatDate(p.d)}`}>
                    {p.km != null && <div>Koşu {fmt(p.km, 1)} km</div>}
                    {p.habit != null && <div>Alıştığın mesafe {fmt(p.habit, 1)} km</div>}
                  </Ipucu>
                )
              }}
            />
            <Line dataKey="km" stroke="none" dot={{ r: 3, fill: 'var(--chart-daily)', stroke: 'none' }} isAnimationActive={false} />
            <Line dataKey="habit" stroke="var(--chart-avg)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="muted" style={note}>Son 90 gün, km. Kısa kolay koşular çizgiyi düşürmez; 2 haftadan uzun arada çizgi kesilir ve baştan başlar.</p>
      {children}
    </section>
  )
}

const gunAdi = (d: string) => (d === todayStr() ? 'Bugün' : parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }))

function ReturnPlanView({ plan, freq, minutes, children }: { plan: ReturnPlan; freq: number; minutes: string | null; children: ReactNode }) {
  const next = plan.steps[0]
  const isToday = next.date === todayStr()
  return (
    <>
      <p className="ust">{isToday ? 'Bugün koş' : `Bugün dinlen · sıradaki ${gunAdi(next.date)}`}</p>
      <p className="dev">{fmtKmRange(next.fromKm, next.km).replace(' km', '')}<i>km</i></p>
      <p style={{ margin: 0 }}>
        {minutes ? `${minutes[0].toUpperCase()}${minutes.slice(1)} · ` : ''}kolay tempo <span className="muted">(Z1–Z2, konuşabilecek kadar rahat)</span>
      </p>
      <p className="muted" style={{ ...note, fontSize: '.85rem' }}>
        {plan.held
          ? 'Diz ağrısı notunu yeni kapattın; bu koşuda mesafe artmıyor.'
          : plan.ego != null
            ? 'Son koşun önerinin çok üstündeydi: bir gün fazla dinlen, sıradaki kısa.'
          : plan.bacak?.gun === 'bugun' ? `Bugün bacak çalıştın; koşu en erken yarın. ${RAHAT_TRAINER}`
          : plan.bacak?.zor ? `Dün bacağı tükenişe yakın çalıştın; ağır gelirse bir gün daha bekle. ${RAHAT_TRAINER}`
          : plan.sert ? 'Son 48 saatte başka bir sporda yüksek nabza çıktın; koşu en erken yarın.'
          : plan.walkRun ? 'Uzun aradan sonra yürüyüş araları vermen normal.'
          : plan.started
            ? 'Zorlanırsan yürüyüş araları ver.'
            : plan.gapDays > 14 ? `Son koşun ${plan.gapDays} gün önceydi.` : `Son 4 haftada yalnızca ${plan.runs28} koşu var.`}
      </p>
      {plan.steps.length > 1 && (
        <ol className="yol" aria-label="Sıradaki dönüş koşuları">
          {plan.steps.map((s, i) => <li key={s.date} className={i === 0 ? 'simdi' : ''}><strong>{fmtKmRange(s.fromKm, s.km).replace(' km', '')}</strong><small>{gunAdi(s.date)}</small></li>)}
        </ol>
      )}
      {children}
      <details>
        <summary>Dönüş planı nasıl ilerliyor?</summary>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          Hedef {fmt(plan.targetKm, 1)} km ({plan.baseKnown ? 'aradan önceki 8 haftanın ortanca koşusu, en az 6 km' : 'önceki 8 haftada 3\'ten az koşu olduğu için varsayılan'}), yaklaşık {plan.left} koşu. Ulaşınca normal öneriler döner.
          {freq > 3 && ' Dönüş planında haftada en fazla 3 koşu var.'} İlk koşu 4–5 km. Sonra üst sınır her koşuda yarım km (5 km üstünde %10) artar; beklenenden kısa koşarsan artış oradan sürer. Koşular arasında en az 1 boş gün bırakılır. Plan gerçek koşularına göre yenilenir; 14 günden uzun arada baştan kurulur. Başlangıç mesafesi ve artış adımı varsayımdır, kanıtlanmış eşik değildir. Ağrın varsa plandan bağımsız olarak koşma.
        </p>
      </details>
    </>
  )
}

const FREQ_KEY = 'spor_haftalik_kosu'

// Sekmelerin ortak koşu durumu: sıklık, ağrı notu, dönüş planı ve sıradaki antrenman.
export function useKosuDurumu(acts: Activity[]) {
  const [secilen, setSecilen] = useState(() => {
    const v = Number(localStorage.getItem(FREQ_KEY))
    return v >= 1 && v <= 4 ? v : null
  })
  const freq = secilen ?? defaultFreq(acts)
  const setFreq = (n: number) => { setSecilen(n); localStorage.setItem(FREQ_KEY, String(n)) }
  const painQ = useKneePain(todayStr())
  const clearedOn = painQ.data?.clearedOn ?? null
  const { run } = usePusula(todayStr())
  const plan = useMemo(() => returnPlan(acts, freq, clearedOn), [acts, freq, clearedOn])
  const w = useMemo(() => nextWorkout(acts, freq, run === 'easy' || run === 'easyOrRest' ? run : 'normal', clearedOn), [acts, freq, run, clearedOn])
  return { freq, setFreq, painQ, clearedOn, run, plan, w, pain: (painQ.data?.active.length ?? 0) > 0 }
}
export type KosuDurumu = ReturnType<typeof useKosuDurumu>

// Sıradaki antrenman: sıralı kurallar, ilk tutan belirler; nedeni her zaman yazılır.
export function NextWorkoutCard({ acts, k }: { acts: Activity[]; k: KosuDurumu }) {
  const { freq, setFreq, painQ, clearedOn, run, plan, w, pain } = k
  if (!w || painQ.isPending) return null
  return (
    <section className="card spor-ana">
      <h2>Sıradaki antrenman</h2>
      {painQ.error && <p className="error">Diz ağrısı notu kontrol edilemedi.</p>}
      {pain ? (
        <>
          <p className="buyuk">Koşu önerisi durduruldu</p>
          <p style={{ margin: 0 }}>Aktif diz ağrısı notun var. Ağrı sürüyor ya da artıyorsa hekime veya fizyoterapiste danış.</p>
          <p className="muted" style={note}>Geçtiyse notu Gün sayfasında tikle, öneri geri gelir.</p>
        </>
      ) : run === 'stop' ? (
        <>
          <p className="buyuk">Koşu önerisi durduruldu</p>
          <p style={{ margin: 0 }}>Bugün keskin ya da eklemde ağrı işaretledin; sürerse hekime ya da fizyoterapiste danış.</p>
        </>
      ) : run === 'rest' ? (
        <>
          <p className="buyuk">Bugün dinlen</p>
          <p style={{ margin: 0 }}>Kas yorgunluğu çok ağır; koşu yerine dinlenme ya da hafif yürüyüş.</p>
        </>
      ) : plan ? (
        <>
          <ReturnPlanView plan={plan} freq={freq} minutes={runMinutes(acts, plan.steps[0].fromKm, plan.steps[0].km)}><Alisma acts={acts} freq={freq} clearedOn={clearedOn} /></ReturnPlanView>
          {run === 'easyOrRest' && <p className="muted" style={note}>Bugün istersen dinlen.</p>}
        </>
      ) : (
        <>
          <p className="buyuk">{w.title}</p>
          <p style={{ margin: 0 }}>{w.detail}</p>
          <p className="muted" style={{ ...note, fontSize: '.85rem' }}>{w.why}</p>
          <Alisma acts={acts} freq={freq} clearedOn={clearedOn} />
          <details>
            <summary>Öneri nasıl seçiliyor?</summary>
            <p className="muted" style={{ fontSize: '.85rem' }}>
              {FREQ_NOTE[freq]} Kurallar sırayla kontrol edilir, ilk tutan öneriyi belirler: dönüş planı → haftalık hedef doldu mu → önerinin çok üstünde koşu, yeni dönüş ya da 4'ten az düzenli hafta: kademeli kolay koşu → boş gün → haftalık plan. Sert gün (bütün sporlar) ve kas yorgunluğu öneriyi yalnızca hafifletir. Ağrın varsa öneriden bağımsız olarak koşma. Nabız aralıkları Strava'daki bölgelerinden.
            </p>
          </details>
        </>
      )}
      <details>
        <summary>Haftada {freq} koşu · değiştir</summary>
        <div className="chips" role="group" aria-label="Haftada kaç gün koşacaksın">
          {[1, 2, 3, 4].map((n) => <button key={n} type="button" className={n === freq ? 'active' : ''} aria-pressed={n === freq} onClick={() => setFreq(n)}>{n} gün</button>)}
        </div>
      </details>
    </section>
  )
}

// Koşuya alışma: tek satır mesafe trendi ve haritadan çıkan uyarı. Harita mesafeyi hiçbir zaman artırmaz.
function Alisma({ acts, freq, clearedOn }: { acts: Activity[]; freq: number; clearedOn: string | null }) {
  const r = useMemo(() => runTrend(acts, freq, clearedOn), [acts, freq, clearedOn])
  const geride = useMemo(() => kosuyaAlismayan(vucutHaritasi(acts, secimOku(), todayStr())), [acts])
  if (!r && !geride) return null
  return (
    <p className="alisma">
      {r && <>Alıştığın mesafe <strong>{fmt(r.habitKm, 1)} km</strong>. </>}
      {r?.ego != null && `Son koşun ${fmt(r.ego, 1)} km'ydi; nefesin yetse de bacakların henüz alışmadı. `}
      {geride && `Kalbin düzenli çalışsa da ${geride} koşuya henüz alışık değil.`}
    </p>
  )
}

const KUVVET: [string, string][] = [
  ['Sandalyeye otur kalk ya da squat', 'dizi taşıyan ön bacak ve kalça'],
  ['Kalça köprüsü', 'sırtüstü yat, kalçayı kaldır'],
  ['Yan yatıp bacak açma', 'dizi içe kaçırmayan yan kalça'],
  ['Ayakta topuk kaldırma', 'baldır ve Aşil tendonu'],
]

// Bu hafta: koşu ve kuvvet günleri nokta nokta, toplam süre. Km hedefi bilerek yok.
export function WeekCard({ acts, k }: { acts: Activity[]; k: KosuDurumu }) {
  const mon = weekStart(todayStr())
  const kuvvet = useMemo(() => kuvvetGunleri(acts, secimOku(), mon), [acts, mon])
  const hafta = acts.filter((a) => activityDate(a) >= mon)
  const kosu = hafta.filter((a) => ALL_RUN_TYPES.includes(a.sport_type)).length
  const hedef = k.plan ? Math.min(3, k.freq) : k.freq
  const nokta = (n: number, h: number) => <span className="noktalar" aria-hidden="true">{Array.from({ length: Math.max(n, h) }, (_, i) => <i key={i} className={i < n ? 'dolu' : ''} />)}</span>
  return (
    <section className="card">
      <h2>Bu hafta</h2>
      <dl className="olculer">
        <div><dt>Koşu</dt><dd>{kosu}<i>/ {hedef}</i></dd>{nokta(kosu, hedef)}</div>
        <div><dt>Kuvvet</dt><dd>{kuvvet.gun}<i>/ 2</i></dd>{nokta(kuvvet.gun, 2)}</div>
        <div><dt>Toplam süre</dt><dd className="sure">{fmtDuration(hafta.reduce((s, a) => s + (a.moving_time_s ?? 0), 0))}</dd><small>{hafta.length} aktivite</small></div>
      </dl>
      {kuvvet.bacak < 2 && !k.pain && (k.run === 'normal' || k.run === 'easy') && !k.painQ.isPending && !k.painQ.error && (
        <details>
          <summary>20 dakikalık bacak kuvveti</summary>
          <div>
            <ul className="hareketler">{KUVVET.map(([ad, ne]) => <li key={ad}>{ad}<small className="muted">{ne}</small></li>)}</ul>
            <p className="muted" style={{ margin: 0, fontSize: '.8rem' }}>
              Her biri 2–3 tur, 8–12 tekrar; sonunda 2–3 tekrar daha yapabilecek gücün kalsın. Sert koşudan önceki güne koyma, ağrı olursa bırak.
              Kalça ve diz kuvveti diz kapağı çevresi ağrısının tedavisinde öneriliyor (Willy 2019); koşu sakatlığını önlediği kesin değil (Wu 2024).
            </p>
          </div>
        </details>
      )}
    </section>
  )
}

// ayri: açıklama grafiğin altında değil, kendi kartında (geniş ekranda grafiğin yanına düşer).
export function KosuTrendi({ acts, k, ayri = false }: { acts: Activity[]; k: KosuDurumu; ayri?: boolean }) {
  const not = <RunTrendNote acts={acts} freq={k.freq} clearedOn={k.clearedOn} />
  return <RunTrendChart acts={acts} freq={k.freq} clearedOn={k.clearedOn}>{ayri ? null : not}</RunTrendChart>
}
export function KosuAlismaKarti({ acts, k }: { acts: Activity[]; k: KosuDurumu }) {
  const var_ = useMemo(() => runTrend(acts, k.freq, k.clearedOn) != null, [acts, k.freq, k.clearedOn])
  return var_ ? <section className="card trend-not"><RunTrendNote acts={acts} freq={k.freq} clearedOn={k.clearedOn} /></section> : null
}
