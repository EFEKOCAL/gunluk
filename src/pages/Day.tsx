import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { addDays, daysBetween, formatKg, nextMeasureDate } from '../date'
import { computeTrend, trendAt } from '../trend'
import { fmt, fmtDuration, fmtMin, fmtNum } from '../format'
import WeightForm from '../WeightForm'
import { fiberTarget, fiberTotals, measuredExpenditure, targetsFor } from '../nutrition'
import Progress from '../Progress'
import Ikon from '../components/Ikon'
import DateBar from '../components/DateBar'
import OneriCard from '../components/OneriCard'
import PusulaCard, { DinlenmeCard, aksamMi } from '../components/PusulaCard'
import TodayCard from '../components/TodayCard'
import UpcomingSide from '../components/UpcomingSide'
import EksikKayit from '../components/EksikKayit'
import SleepCard from '../components/SleepCard'
import { YediGunOzeti } from '../components/YediGun'
import { useGenis } from '../genis'
import { useSelectedDate } from '../selectedDate'
import { mealLabel } from './food/foodData'
import { fmtKm, sportLabel } from '../strava'
import { useProfile } from '../data/profile'
import { useWeightWindow } from '../data/weights'
import { useIntake } from '../data/intake'
import { useStravaStatus } from '../data/strava'
import { useDayData } from '../data/day'
import { useWater } from '../data/water'
import { waterTarget } from '../water'
import { useGuest } from '../data/local'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

// Özet karosu: ad, büyük sayı, kısa not, varsa hedef çubuğu. Boş değer soluk "—". to yerine onClick verilirse düğmedir.
function Karo({ to, onClick, label, value, unit, sub, children }: { to?: string; onClick?: () => void; label: string; value: string | null; unit?: string; sub?: string; children?: ReactNode }) {
  const ic = (
    <>
      <span className="k">{label}</span>
      <span className={`v${value == null ? ' bos' : ''}`}>{value ?? '—'}{value != null && unit && <small className="muted"> {unit}</small>}</span>
      <span className="s">{sub}</span>
      {children}
    </>
  )
  return to ? <Link to={to} className="karo">{ic}</Link> : <button type="button" className="karo" onClick={onClick}>{ic}</button>
}

export default function Day() {
  const { date, today } = useSelectedDate()
  const [editing, setEditing] = useState(false)
  const [editingDate, setEditingDate] = useState(date)
  if (editingDate !== date) { // gün değişince düzenleme modu kapanır
    setEditingDate(date)
    setEditing(false)
  }

  const profileQ = useProfile()
  const wQ = useWeightWindow(date)
  const intakeQ = useIntake(addDays(date, -28), addDays(date, -1))
  const dayQ = useDayData(date, today)
  const stravaQ = useStravaStatus()
  const waterQ = useWater(date)
  const guest = useGuest()
  const genis = useGenis()

  const profile = profileQ.data ?? null
  const stravaConnected = stravaQ.data ? stravaQ.data.connected : null // fonksiyon yoksa yalnızca etkinlikleri göster
  const d = dayQ.data

  // Trend yalnızca seçili tarihe kadarki 120 günlük pencereden (data/weights.ts).
  const trend = useMemo(() => computeTrend(wQ.data ?? []), [wQ.data])
  const ana = trendAt(trend, date)
  const last = wQ.data?.[wQ.data.length - 1]
  const weight = last && last.date === date ? last : null
  const measure = useMemo(() => measuredExpenditure(intakeQ.data ?? [], trend, date), [intakeQ.data, trend, date])
  const targets = targetsFor(profile, ana, measure, date)

  const ready = !dayQ.isPending && !wQ.isPending && !profileQ.isPending && !intakeQ.isPending
  const meals = d?.meals ?? []
  const activities = d?.activities ?? []
  const studies = d?.studies ?? []
  const readings = d?.readings ?? []
  const review = d?.review ?? null
  const totalKcal = meals.reduce((s, r) => s + r.kcal, 0)
  const totalProtein = meals.reduce((s, r) => s + r.protein, 0)
  const fiber = fiberTotals(meals)
  const fiberT = fiberTarget(targets.kcal)
  const sportSec = activities.reduce((s, a) => s + (a.moving_time_s ?? 0), 0)
  const focusMin = studies.reduce((s, r) => s + r.minutes, 0)
  const waterMl = (waterQ.data ?? []).reduce((s, w) => s + w.ml, 0)
  const waterKg = ana ?? last?.kg ?? null
  const waterT = waterKg != null ? waterTarget(waterKg, profile?.height_cm ?? null, profile?.sex ?? null).target : null
  const mealError = d?.mealError || (intakeQ.error ? msg(intakeQ.error) : '')

  // Sonraki ölçüm tarihi kurala bağlı (date.ts). Kart: bugün ya da tam ölçüm günü ve henüz geldiyse.
  const next = nextMeasureDate(d?.lastMeasure ?? null, profile?.measure_weekday ?? 1, today)
  const showMeasureDay = ready && Boolean(d?.measureLoaded) && !d?.hasMeasure && date >= next && (date === today || date === next)
  const lateDays = daysBetween(next, today)
  const measureTitle = date === today ? (lateDays > 0 ? `Ölçüm ${lateDays} gün gecikti` : 'Bugün ölçüm günü') : 'Ölçüm günü'

  const loading = <p className="muted">Yükleniyor…</p>
  const retry = (fn: () => unknown) => <button onClick={() => fn()}>Tekrar dene</button>

  const kiloFormu = ready && !wQ.isError && (editing || !weight)
  const olcuGunu = showMeasureDay && (
    <Link to={`/vucut?sekme=olculer&tarih=${date}`} className="card nasil-link"><span>{measureTitle}<small className="muted">ölçüleri gir</small></span><Ikon ad="ileri" boy={18} /></Link>
  )

  const bugun = date === today
  const aksam = bugun && aksamMi()
  const uyku = <SleepCard key={'uyku' + date} date={date} isToday={bugun} />
  const dinlenme = bugun && <DinlenmeCard key={'dinlenme' + today} today={today} />
  const plan = (
    <>
      <div className="card birlesik">
        {bugun && <OneriCard today={today} />}
        <TodayCard key={date} />
      </div>
      {ready && bugun && intakeQ.data && <EksikKayit days={intakeQ.data} today={today} />}
      {olcuGunu}
    </>
  )
  const ozet = (
    <>
          <section className="karolar" aria-label="Günün özeti">
            <Karo
              onClick={() => setEditing(!editing)}
              label="Kilo"
              value={ready && weight ? formatKg(weight.kg) : null}
              unit="kg"
              sub={!ready ? undefined : ana != null ? `ana kilo ${fmt(ana)}${profile?.goal_kg != null ? ` · hedefe ${fmt(Math.abs(profile.goal_kg - ana))}` : ''}` : undefined}
            />
            <Karo
              to="/yemek"
              label="Kalori"
              value={ready && meals.length > 0 ? fmt(totalKcal, 0) : null}
              unit="kcal"
              sub={!ready ? undefined : targets.kcal != null ? `hedef ${fmt(targets.kcal, 0)}` : !measure.ready ? `keşif dönemi: ${measure.logged}/${measure.needLogged} gün, ${measure.weighIns}/${measure.needWeighIns} tartı` : undefined}
            >
              {ready && targets.kcal != null && <Progress thin value={totalKcal} target={targets.kcal} label="Kalori" />}
            </Karo>
            <Karo to="/yemek" label="Protein" value={ready && meals.length > 0 ? fmt(totalProtein, 0) : null} unit="g" sub={ready && targets.protein != null ? `hedef ${fmt(targets.protein, 0)}` : undefined}>
              {ready && targets.protein != null && <Progress thin kind="floor" value={totalProtein} target={targets.protein} label="Protein" />}
            </Karo>
            <Karo to="/yemek" label="Su" value={fmtNum(waterMl / 1000)} unit="L" sub={waterT != null ? `hedef ${fmtNum(waterT / 1000)}` : undefined}>
              {waterT != null && <Progress thin kind="floor" value={waterMl} target={waterT} label="Su" />}
            </Karo>
          </section>

          {wQ.isError && <section className="card"><p className="error">{msg(wQ.error)}</p>{retry(wQ.refetch)}</section>}
          {kiloFormu && (
            <section className="card compact">
              <h2>Kilo</h2>
              {weight?.note && <p className="muted">{weight.note}</p>}
              <WeightForm key={`${date}-${weight?.id ?? 'yeni'}`} inline date={date} initialKg={weight?.kg} initialNote={weight?.note} onSaved={() => setEditing(false)} />
            </section>
          )}
    </>
  )
  const kayitlar = (
          <section className="card" aria-label="Günün kayıtları">
            <div className="bolum">
              <div className="kart-bas"><h2>Yemek</h2><Link to={meals.length ? '/yemek' : '/yemek?ekle=1'}>{meals.length ? 'Düzenle' : 'Yemek ekle'}</Link></div>
              {!ready ? (
                loading
              ) : mealError ? (
                <>
                  <p className="error">{mealError}</p>
                  {retry(() => { dayQ.refetch(); intakeQ.refetch() })}
                </>
              ) : meals.length === 0 ? (
                <p className="muted">Henüz yemek girilmedi</p>
              ) : (
                <>
                  <ul className="list">
                    {[...new Set(meals.map((r) => r.meal))].sort((a, b) => a - b).map((n) => (
                      <li key={n}>
                        <span>{mealLabel(n)}</span>
                        <span className="muted">{fmt(meals.filter((r) => r.meal === n).reduce((s, r) => s + r.kcal, 0), 0)} kcal</span>
                      </li>
                    ))}
                  </ul>
                  <div className="olcu-satir">
                    <span>Lif{fiber.unknown > 0 && <small className="muted"> · {fiber.unknown} kalemin lif bilgisi yok</small>}</span>
                    <span><b>{fmt(fiber.total, 0)}</b> / {fiberT} g</span>
                    <Progress thin kind="floor" value={fiber.total} target={fiberT} label="Lif" />
                  </div>
                </>
              )}
            </div>

            <div className="bolum">
              <div className="kart-bas"><h2>Spor</h2>{ready && sportSec > 0 && <span className="deger">{fmtDuration(sportSec)}</span>}</div>
        {!ready ? (
          loading
        ) : d?.sportError && stravaConnected !== false ? (
          <>
            <p className="error">{d.sportError}</p>
            {retry(dayQ.refetch)}
          </>
        ) : activities.length > 0 ? (
          <ul className="list">
            {activities.map((a) => (
              <li key={a.id}>
                <span>
                  <strong>{a.name ?? sportLabel(a.sport_type)}</strong>
                  <small className="muted" style={{ display: 'block' }}>
                    {[
                      sportLabel(a.sport_type),
                      (a.distance_m ?? 0) > 0 ? fmtKm(a.distance_m!) : '',
                      a.moving_time_s ? fmtDuration(a.moving_time_s) : '',
                      a.calories ? `${fmt(a.calories, 0)} kcal` : '',
                    ].filter(Boolean).join(' · ')}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        ) : stravaConnected === false && !guest ? (
          <Link to="/spor">Strava'yı bağla</Link>
        ) : (
          <p className="muted" style={{ margin: 0 }}>Bu gün aktivite yok</p>
        )}
            </div>

            <div className="bolum">
              <div className="kart-bas"><h2>Çalışma</h2>{ready && focusMin > 0 && <span className="deger">{fmtMin(focusMin)}</span>}</div>
        {!ready ? (
          loading
        ) : d?.studyError ? (
          <>
            <p className="error">{d.studyError}</p>
            {retry(dayQ.refetch)}
          </>
        ) : studies.length === 0 && !review ? (
          <Link to="/calisma">Odak bloğu başlat</Link>
        ) : (
          <ul className="list">
            {studies.map((s) => (
              <li key={s.course}>
                <span>
                  {s.course} · {fmtMin(s.minutes)} net · {s.blocks} blok
                </span>
              </li>
            ))}
            {review && (
              <li>
                <span>Tekrar: {review.count} oturum{review.answers > 0 && ` · ${review.correct}/${review.answers} doğru`}</span>
              </li>
            )}
          </ul>
        )}
            </div>

            <div className="bolum">
              <div className="kart-bas"><h2>Okuma</h2>{readings.length > 0 && <Link to="/okuma">Düzenle</Link>}</div>
        {!ready ? (
          loading
        ) : d?.readingError ? (
          <>
            <p className="error">{d.readingError}</p>
            {retry(dayQ.refetch)}
          </>
        ) : readings.length === 0 ? (
          <Link to="/okuma">Okuma kaydı gir</Link>
        ) : (
          <ul className="list">
            {readings.map((r) => (
              <li key={r.id}>
                <span>
                  {r.title} · {r.pages.toLocaleString('tr-TR')} sayfa ({r.prev.toLocaleString('tr-TR')} → {r.page_to.toLocaleString('tr-TR')})
                </span>
              </li>
            ))}
          </ul>
        )}
            </div>
          </section>
  )
  const haftalik = <Link to="/hafta" className="card nasil-link"><span>Haftalık özet<small className="muted">kilo, yemek, spor, çalışma, okuma ve uyku yan yana</small></span><Ikon ad="ileri" boy={18} /></Link>

  return (
    <div className="genis">
      <DateBar />
      {dayQ.isError && <p className="error">{'Yüklenemedi: ' + msg(dayQ.error)}</p>}
      {genis ? (
        // ne yapacağım | bugün ne oldu | dinlenme ve son günler
        <div className="sutunlar gun-izgara">
          <div>
            {bugun && <PusulaCard key={today} today={today} />}
            {plan}
            <UpcomingSide />
          </div>
          <div>{ozet}{kayitlar}</div>
          <div>
            {aksam ? <>{dinlenme}{uyku}</> : <>{uyku}{dinlenme}</>}
            <YediGunOzeti intake={intakeQ.data ?? []} kcalToday={totalKcal} />
          </div>
        </div>
      ) : (
        <div className="duzen">
          <div>
            {bugun && <PusulaCard key={today} today={today} />}
            {aksam && <>{dinlenme}{uyku}</>}
            {plan}
          </div>
          <div>
            {ozet}
            {!aksam && <>{uyku}{dinlenme}</>}
            {kayitlar}
            <UpcomingSide />
            {haftalik}
          </div>
        </div>
      )}
    </div>
  )
}
