// Spor sayfası kartları: koşu trendi, sıradaki antrenman, bu hafta, yoğunluk dağılımı.
import { useMemo, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useKneePain } from '../data/habits'
import { usePusula } from '../data/checkin'
import { formatDate, parseDate, todayStr, weekStart } from '../date'
import Ipucu from './Ipucu'
import KosuTrendGrafik from './KosuTrendGrafik'
import { fmt, fmtDuration } from '../format'
import { activityDate, type Activity } from '../strava'
import type { ReturnPlan } from '../sport'
import { kosuyaAlismayan, kuvvetGunleri, kuvvetGunuMu, secimOku, vucutHaritasi } from '../vucutHaritasi'
import { ALL_RUN_TYPES, EN_UZUN_KM, RAHAT_TRAINER, FREQ_NOTE, defaultFreq, fmtKmRange, intensityWeekly, kosuHaftalari, nextWorkout, returnPlan, runLimit, runMinutes, runTrend } from '../sport'

const note = { margin: '.5rem 0 0', fontSize: '.8rem' } as const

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

// Koşu trendi: büyük sayı haftalık hacim, altında hafta hafta km, hacim çizgisi ve koşu kutuları.
export function KosuTrendi({ acts, k }: { acts: Activity[]; k: KosuDurumu }) {
  const data = useMemo(() => kosuHaftalari(acts), [acts])
  const r = useMemo(() => runTrend(acts, k.freq, k.clearedOn), [acts, k.freq, k.clearedOn])
  const lim = useMemo(() => runLimit(acts), [acts])
  if (!data.some((x) => x.gun)) return null
  const son4 = data.slice(-4).reduce((t, x) => t + Math.min(3, x.gun), 0)
  return (
    <section className="card kosu-trendi">
      <h2>Koşu trendi</h2>
      <p className="big">{fmt(data[data.length - 1].hacim, 1)} <small>km/hafta · son 4 hafta</small></p>
      <p className="kosu-duzen"><strong>{son4} / 12 kutu dolu</strong> <span className="muted">· bu hafta ve önceki 3 hafta, haftada 3 koşu</span></p>
      <KosuTrendGrafik data={data} />
      <div className="legend wrap">
        <span><i className="bar" />Hacim</span>
        <span><i className="kare" />O haftanın km'si</span>
        <span><i className="kare dolu" />Koştuğun gün</span>
      </div>
      <details>
        <summary>Bu nasıl hesaplanıyor?</summary>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          Hacim, son 28 günde koştuğun toplam km'nin dörtte biridir. Geriden gelir: eski bir uzun koşu 28 günü doldurup çıkınca, sen koşuyor olsan da düşebilir. Ne kadar koştuğunu gösterir, ne kadar koşman gerektiğini ya da güvende olduğunu değil.
          {lim && !lim.paused && ` Son 30 günün en uzun koşusu ${fmt(lim.longestKm, 1)} km; tek koşuda bunun %10'undan fazla üstüne çıkanlarda sakatlık daha sık görülmüş (Frandsen 2025).`}
          {r && ` Önerilen mesafe ayrı hesaplanır ve şu an en çok ${fmt(r.capKm, 0)} km olabilir (${r.weeks} düzenli hafta, haftada en az ${r.need} koşu). 3 düzenli haftada ${EN_UZUN_KM} km'ye açılır, orada durur. Bu sayılar varsayımdır, kanıtlanmış eşik değildir.`}
        </p>
      </details>
    </section>
  )
}

const gunAdi = (d: string) => (d === todayStr() ? 'Bugün' : parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }))

function ReturnPlanView({ plan, freq, kuvvet, minutes, children }: { plan: ReturnPlan; freq: number; kuvvet: boolean; minutes: string | null; children: ReactNode }) {
  const next = plan.steps[0]
  const isToday = next.date === todayStr()
  return (
    <>
      {kuvvet && <KuvvetGunu />}
      <p className="ust">{kuvvet ? `Sıradaki koşu · ${gunAdi(next.date)}` : isToday ? 'Bugün koş' : `Bugün dinlen · sıradaki ${gunAdi(next.date)}`}</p>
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
  const pain = (painQ.data?.active.length ?? 0) > 0
  const kosuGunu = plan ? plan.steps[0].date === todayStr() : w?.tur !== 'dinlen'
  const kuvvet = !kosuGunu && !pain && !painQ.isPending && !painQ.error && (run === 'normal' || run === 'easy') && kuvvetGunuMu(acts, todayStr())
  return { freq, setFreq, painQ, clearedOn, run, plan, w, pain, kuvvet }
}
export type KosuDurumu = ReturnType<typeof useKosuDurumu>

// Sıradaki antrenman: sıralı kurallar, ilk tutan belirler; nedeni her zaman yazılır.
export function NextWorkoutCard({ acts, k }: { acts: Activity[]; k: KosuDurumu }) {
  const { freq, setFreq, painQ, clearedOn, run, plan, w, pain, kuvvet } = k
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
          <ReturnPlanView plan={plan} freq={freq} kuvvet={kuvvet} minutes={runMinutes(acts, plan.steps[0].fromKm, plan.steps[0].km)}><Alisma acts={acts} freq={freq} clearedOn={clearedOn} /></ReturnPlanView>
          {run === 'easyOrRest' && <p className="muted" style={note}>Bugün istersen dinlen.</p>}
        </>
      ) : (
        <>
          {kuvvet && <KuvvetGunu />}
          <p className="buyuk">{w.title}</p>
          <p style={{ margin: 0 }}>{w.detail}</p>
          <p className="muted" style={{ ...note, fontSize: '.85rem' }}>{w.why}</p>
          <Alisma acts={acts} freq={freq} clearedOn={clearedOn} />
          <details>
            <summary>Öneri nasıl seçiliyor?</summary>
            <p className="muted" style={{ fontSize: '.85rem' }}>
              {FREQ_NOTE[freq]} Önce dönüş planına, sonra haftalık koşu sayısına bakılır. Haftada bir koşu biraz daha uzun, kalanlar kısa ve kolaydır; koşular arasında boş gün kalır. Önerinin çok üstünde koşarsan sıradaki kısalır. Tempolu antrenman önerilmez. Sert gün ve kas yorgunluğu öneriyi yalnızca hafifletir. Ağrın varsa öneriden bağımsız olarak koşma. Nabız aralıkları Strava'daki bölgelerinden.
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

// Koşuya alışma uyarıları: çok uzun son koşu ve haritada geride kalan bölge. Harita mesafeyi hiçbir zaman artırmaz.
function Alisma({ acts, freq, clearedOn }: { acts: Activity[]; freq: number; clearedOn: string | null }) {
  const r = useMemo(() => runTrend(acts, freq, clearedOn), [acts, freq, clearedOn])
  const geride = useMemo(() => kosuyaAlismayan(vucutHaritasi(acts, secimOku(), todayStr())), [acts])
  if (r?.ego == null && !geride) return null
  return (
    <p className="alisma">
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

const KuvvetListesi = () => (
  <div>
    <ul className="hareketler">{KUVVET.map(([ad, ne]) => <li key={ad}>{ad}<small className="muted">{ne}</small></li>)}</ul>
    <p className="muted" style={{ margin: 0, fontSize: '.8rem' }}>
      Her biri 2–3 tur, 8–12 tekrar; sonunda 2–3 tekrar daha yapabilecek gücün kalsın. Kolaylaşınca ağırlık ekle. Ağrı olursa bırak.
      Kalça ve diz kuvveti diz kapağı çevresi ağrısının tedavisinde öneriliyor (Willy 2019). Koşu sakatlığını önlediği kesin değil; gözetimli programlarda sonuç daha iyi (Wu 2024).
    </p>
  </div>
)

// Koşusuz gün: dinlenme yerine bacak kuvveti. Salonda yapılan bacak günü de sayılır.
const KuvvetGunu = () => (
  <div className="kuvvet-gunu">
    <p className="buyuk">Bugün bacak kuvveti</p>
    <p style={{ margin: 0 }}>20 dakika yeter; salona gidiyorsan oradaki bacak günün de sayılır.</p>
    <details><summary>Hareketler</summary><KuvvetListesi /></details>
  </div>
)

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
      {!k.kuvvet && kuvvet.bacak < 2 && !k.pain && (k.run === 'normal' || k.run === 'easy') && !k.painQ.isPending && !k.painQ.error && (
        <details><summary>20 dakikalık bacak kuvveti</summary><KuvvetListesi /></details>
      )}
    </section>
  )
}
