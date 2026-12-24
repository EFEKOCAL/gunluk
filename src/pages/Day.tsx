import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, daysBetween, formatKg, nextMeasureDate } from '../date'
import { computeTrend, trendAt } from '../trend'
import { fmt, fmtDuration, fmtMin, fmtNum } from '../format'
import WeightForm from '../WeightForm'
import { fiberTarget, fiberTotals, measuredExpenditure, targetsFor } from '../nutrition'
import Progress from '../Progress'
import DateBar from '../components/DateBar'
import OneriCard from '../components/OneriCard'
import PusulaCard from '../components/PusulaCard'
import TodayCard from '../components/TodayCard'
import UpcomingSide from '../components/UpcomingSide'
import EksikKayit from '../components/EksikKayit'
import SleepCard from '../components/SleepCard'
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

// Özet şeridi kutusu: mono etiket + serif sayı. Boş değer soluk "—".
function Cell({ to, label, value, sub }: { to: string; label: string; value: string | null; sub?: string }) {
  return (
    <Link to={to}>
      <span className="k">{label}</span>
      <span className={`v${value == null ? ' empty' : ''}`}>{value ?? '—'}</span>
      {sub && <span className="s">{sub}</span>}
    </Link>
  )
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
  const pages = readings.reduce((s, r) => s + r.pages, 0)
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

  return (
    <>
      <DateBar />
      <p style={{ margin: '-.5rem 0 .75rem', textAlign: 'right' }}><small><Link to="/hafta">Haftalık özet →</Link></small></p>
      {dayQ.isError && <p className="error">{'Yüklenemedi: ' + msg(dayQ.error)}</p>}

      <UpcomingSide />
      {date === today && (
        <>
          <PusulaCard key={today} today={today} />
          <SleepCard date={date} isToday />
          <OneriCard today={today} />
        </>
      )}
      <TodayCard key={date} />
      {ready && date === today && intakeQ.data && <EksikKayit days={intakeQ.data} today={today} />}

      <section className="card summary" aria-label="Günün özeti">
        <Cell
          to="/vucut"
          label="Kilo"
          value={ready && weight ? `${formatKg(weight.kg)} kg` : null}
          sub={ready && ana != null ? `Ana ${fmt(ana)} kg` : undefined}
        />
        <Cell
          to="/yemek"
          label="Kalori"
          value={ready && meals.length > 0 ? fmt(totalKcal, 0) : null}
          sub={ready ? (targets.kcal != null ? `hedef ${fmt(targets.kcal, 0)}` : !measure.ready ? 'keşif dönemi' : undefined) : undefined}
        />
        <Cell
          to="/yemek"
          label="Protein"
          value={ready && meals.length > 0 ? `${fmt(totalProtein, 0)} g` : null}
          sub={ready && targets.protein != null ? `hedef ${fmt(targets.protein, 0)}` : undefined}
        />
        <Cell
          to="/spor"
          label="Spor"
          value={ready && activities.length > 0 && sportSec > 0 ? fmtDuration(sportSec) : null}
          sub={ready && activities.length > 0 ? `${activities.length} aktivite` : undefined}
        />
        <Cell
          to="/calisma"
          label="Odak"
          value={ready && focusMin > 0 ? fmtMin(focusMin) : null}
          sub={ready && pages > 0 ? `${pages.toLocaleString('tr-TR')} sayfa okuma` : undefined}
        />
      </section>

      <section className="card compact">
        <h2>Kilo</h2>
        {!ready ? (
          loading
        ) : wQ.isError ? (
          <>
            <p className="error">{msg(wQ.error)}</p>
            {retry(wQ.refetch)}
          </>
        ) : weight && !editing ? (
          <>
            <div className="emptyrow">
              <p className="big" style={{ margin: 0 }}>{formatKg(weight.kg)} kg</p>
              <button className="small" onClick={() => setEditing(true)}>Düzenle</button>
            </div>
            {(ana != null || weight.note) && (
              <p className="muted" style={{ margin: '.25rem 0 0' }}>
                <small>
                  {ana != null && `Ana kilo ${fmt(ana)} kg`}
                  {ana != null && profile?.goal_kg != null && ` · Hedefe ${fmt(Math.abs(profile.goal_kg - ana))} kg`}
                  {weight.note && `${ana != null ? ' · ' : ''}${weight.note}`}
                </small>
              </p>
            )}
          </>
        ) : (
          <WeightForm key={`${date}-${weight?.id ?? 'yeni'}`} inline date={date} initialKg={weight?.kg} initialNote={weight?.note} onSaved={() => setEditing(false)} />
        )}
      </section>

      <section className="card compact">
        <h2>Yemek</h2>
        {!ready ? (
          loading
        ) : mealError ? (
          <>
            <p className="error">{mealError}</p>
            {retry(() => { dayQ.refetch(); intakeQ.refetch() })}
          </>
        ) : meals.length === 0 ? (
          <>
            <div className="emptyrow">
              <p className="muted">Henüz yemek girilmedi</p>
              <Link to="/yemek?ekle=1">Yemek ekle</Link>
            </div>
      <div>
        <Link to="/yemek" className="stat-line" style={{ display: 'block', marginTop: '.25rem', color: 'var(--text)' }}>
          Su {fmtNum(waterMl / 1000)}{waterT != null && ` / ${fmtNum(waterT / 1000)}`} L
        </Link>
        <Progress thin kind="floor" value={waterMl} target={waterT} label="Su" />
      </div>
          </>
        ) : (
          <>
            <p className="stat-line" style={{ marginTop: 0 }}>
              {fmt(totalKcal, 0)}{targets.kcal != null && ` / ${fmt(targets.kcal, 0)}`} kcal
            </p>
            {targets.kcal != null ? (
              <Progress thin value={totalKcal} target={targets.kcal} label="Kalori" />
            ) : (
              !measure.ready && <p className="muted"><small>Keşif dönemi: {measure.logged}/{measure.needLogged} gün · {measure.weighIns}/{measure.needWeighIns} tartı</small></p>
            )}
            <p className="stat-line" style={{ marginTop: '.25rem' }}>
              Protein {fmt(totalProtein, 0)}{targets.protein != null && ` / ${fmt(targets.protein, 0)}`} g
            </p>
            <Progress thin kind="floor" value={totalProtein} target={targets.protein} label="Protein" />
            {meals.length > 0 && (
              <>
                <p className="stat-line" style={{ marginTop: '.25rem' }}>Lif {fmt(fiber.total, 0)} / {fiberT} g</p>
                <Progress thin kind="floor" value={fiber.total} target={fiberT} label="Lif" />
                {fiber.unknown > 0 && <p className="muted"><small>{fiber.unknown} kalemin lif bilgisi yok</small></p>}
              </>
            )}
      <div>
        <Link to="/yemek" className="stat-line" style={{ display: 'block', marginTop: '.25rem', color: 'var(--text)' }}>
          Su {fmtNum(waterMl / 1000)}{waterT != null && ` / ${fmtNum(waterT / 1000)}`} L
        </Link>
        <Progress thin kind="floor" value={waterMl} target={waterT} label="Su" />
      </div>
            <ul className="list">
              {[...new Set(meals.map((r) => r.meal))].sort((a, b) => a - b).map((n) => (
                <li key={n}>
                  <span>{mealLabel(n)}</span>
                  <span className="muted">{fmt(meals.filter((r) => r.meal === n).reduce((s, r) => s + r.kcal, 0), 0)} kcal</span>
                </li>
              ))}
            </ul>
            <Link to="/yemek">Yemeği düzenle</Link>
          </>
        )}
      </section>

      {date !== today && <SleepCard date={date} />}

      <section className="card compact">
        <h2>Spor</h2>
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
      </section>

      <section className="card compact">
        <h2>Çalışma</h2>
        {!ready ? (
          loading
        ) : d?.studyError ? (
          <>
            <p className="error">{d.studyError}</p>
            {retry(dayQ.refetch)}
          </>
        ) : studies.length === 0 && !review && readings.length === 0 ? (
          <div className="emptyrow">
            <Link to="/calisma">Odak bloğu başlat</Link>
            <Link to="/calisma?sekme=kitaplar">Okuma kaydı</Link>
          </div>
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
            {readings.map((r) => (
              <li key={r.id}>
                <span>
                  {r.title} · {r.pages.toLocaleString('tr-TR')} sayfa ({r.prev.toLocaleString('tr-TR')} → {r.page_to.toLocaleString('tr-TR')})
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {showMeasureDay && (
        <section className="card compact">
          <h2>{measureTitle}</h2>
          <Link to={`/vucut?sekme=olculer&tarih=${date}`}>Ölçüleri gir</Link>
        </section>
      )}
    </>
  )
}
