import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, type Weight } from '../supabase'
import { addDays, daysBetween, formatDate, parseDate, formatKg, nextMeasureDate, todayStr } from '../date'
import { computeTrend, trendAt } from '../trend'
import { fmt } from '../format'
import WeightForm from '../WeightForm'
import { loadProfile, type Profile } from '../profile'
import { measuredExpenditure, targetsFor, type Measurement } from '../nutrition'
import Progress from '../Progress'
import { loadIntakeDays, mealLabel } from './food/foodData'
import { SESSION_COLS, courseName, fmtMin, isBlock, netOf, toSession } from '../study'
import { ACTIVITY_COLUMNS, callStrava, fmtDuration, fmtKm, sportLabel, toActivity, type Activity } from '../strava'

export default function Day() {
  const [date, setDate] = useState(todayStr())
  const [weight, setWeight] = useState<Weight | null>(null)
  const [ana, setAna] = useState<number | null>(null) // o tarihe kadarki ana kilo
  const [measure, setMeasure] = useState<Measurement>(() => measuredExpenditure([], [], todayStr()))
  const [hasMeasure, setHasMeasure] = useState(false)
  const [lastMeasure, setLastMeasure] = useState<string | null>(null) // genel en son ölçüm tarihi
  const [measureLoaded, setMeasureLoaded] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [meals, setMeals] = useState<{ meal: number; kcal: number; protein: number }[]>([])
  const [mealError, setMealError] = useState('')
  const [activities, setActivities] = useState<Activity[]>([])
  const [sportError, setSportError] = useState('')
  const [studies, setStudies] = useState<{ course: string; minutes: number; blocks: number }[]>([]) // Kendine Gel blokları, net dakika
  const [review, setReview] = useState<{ count: number; answers: number; correct: number } | null>(null) // Kalıcı tekrarları
  const [readings, setReadings] = useState<{ id: string; title: string; page_to: number; prev: number; pages: number }[]>([])
  const [studyError, setStudyError] = useState('')
  const [stravaConnected, setStravaConnected] = useState<boolean | null>(null)
  const [weightFailed, setWeightFailed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [loadedDate, setLoadedDate] = useState<string | null>(null)
  const dateRef = useRef(date) // güncel tarih; load her zaman buna göre çalışır (eski kapanışlar yanlış güne yüklemesin)
  const reqId = useRef(0) // her yükleme isteği için artan sayaç; yalnızca sonuncunun yanıtı yazılır

  const load = useCallback(async () => {
    const id = ++reqId.current
    const d = dateRef.current
    // O tarihe kadarki tüm kilolar: gün kaydı ve ana kilo (trend) için.
    const [w, m, lm, me, ac, intake, ss, rl] = await Promise.all([
      supabase.from('weights').select('id,date,kg,note').lte('date', d).order('date', { ascending: true }),
      supabase.from('measurements').select('id').eq('date', d).maybeSingle(),
      supabase.from('measurements').select('date').order('date', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('meal_entries').select('meal,kcal,protein').eq('date', d),
      // start_date_local yerel saattir: o günün [00:00, ertesi gün 00:00) aralığı
      supabase.from('activities').select(ACTIVITY_COLUMNS).gte('start_date_local', d).lt('start_date_local', addDays(d, 1)).order('start_date_local'),
      loadIntakeDays(addDays(d, -28), addDays(d, -1)),
      // started_at timestamptz: yerel günün [00:00, ertesi gün 00:00) aralığı
      supabase.from('study_sessions').select(SESSION_COLS).gte('started_at', parseDate(d).toISOString()).lt('started_at', parseDate(addDays(d, 1)).toISOString()),
      // O günün okuma kayıtları; önceki sayfa aşağıda kitap başına tek sorguyla alınır.
      supabase.from('reading_logs').select('id,book_id,date,page_to,books(title,start_page)').eq('date', d),
    ])
    type Joined = { id: string; book_id: string; page_to: number; books: { title: string; start_page: number } | { title: string; start_page: number }[] | null }
    const rlRows = (rl.data ?? []) as unknown as Joined[]
    // Her kitap için o günden önceki son kayıt (yoksa başlangıç sayfası kullanılır).
    const prevs = await Promise.all(
      rlRows.map((r) => supabase.from('reading_logs').select('page_to').eq('book_id', r.book_id).lt('date', d).order('date', { ascending: false }).limit(1).maybeSingle()),
    )
    if (reqId.current !== id) return // daha yeni bir istek başladı, eski yanıtı at
    const err = w.error ?? m.error ?? lm.error
    setError(err ? 'Yüklenemedi: ' + err.message : '')
    setMealError(me.error ? 'Yemek yüklenemedi: ' + me.error.message : intake.error)
    setSportError(ac.error ? 'Spor yüklenemedi: ' + ac.error.message : '')
    setActivities((ac.data ?? []).map(toActivity))
    setStudyError(ss.error ?? rl.error ?? prevs.find((p) => p.error)?.error ? 'Çalışma yüklenemedi: ' + (ss.error ?? rl.error ?? prevs.find((p) => p.error)?.error)!.message : '')
    const byCourse = new Map<string, { course: string; minutes: number; blocks: number }>()
    const rv = { count: 0, answers: 0, correct: 0 }
    ;(ss.data ?? []).map(toSession).forEach((r) => {
      if (!isBlock(r)) {
        rv.count++
        rv.answers += r.answers
        rv.correct += r.correct
        return
      }
      const c = courseName(r)
      const cur = byCourse.get(c) ?? { course: c, minutes: 0, blocks: 0 }
      byCourse.set(c, { course: c, minutes: cur.minutes + netOf(r), blocks: cur.blocks + 1 })
    })
    setStudies([...byCourse.values()])
    setReview(rv.count ? rv : null)
    setReadings(
      rlRows.map((r, i) => {
        const b = Array.isArray(r.books) ? r.books[0] : r.books
        const to = Number(r.page_to)
        const prev = prevs[i].data ? Number(prevs[i].data!.page_to) : Number(b?.start_page ?? 0)
        return { id: r.id, title: b?.title ?? 'Kitap', page_to: to, prev, pages: Math.max(0, to - prev) }
      }),
    )
    setWeightFailed(Boolean(w.error))
    const rows = (w.data ?? []).map((r) => ({ ...r, kg: Number(r.kg) }))
    const last = rows[rows.length - 1]
    setWeight(last && last.date === d ? last : null)
    const tr = computeTrend(rows)
    setAna(trendAt(tr, d))
    setMeasure(measuredExpenditure(intake.days, tr, d))
    setHasMeasure(Boolean(m.data))
    setLastMeasure(lm.data?.date ?? null)
    setMeasureLoaded(!m.error && !lm.error)
    setMeals((me.data ?? []).map((r) => ({ meal: Number(r.meal), kcal: Number(r.kcal), protein: Number(r.protein) })))
    setEditing(false)
    setLoadedDate(d)
  }, [])

  useEffect(() => {
    load()
  }, [date, load])

  function changeDate(d: string) {
    dateRef.current = d
    setDate(d)
  }

  useEffect(() => {
    loadProfile().then((r) => setProfile(r.profile))
  }, [])

  useEffect(() => {
    callStrava<{ connected: boolean }>({ action: 'status' })
      .then((s) => setStravaConnected(s.connected))
      .catch(() => setStravaConnected(null)) // fonksiyon yoksa kart bağlı olmayan gibi davranmaz, yalnızca etkinlikleri gösterir
  }, [])

  const ready = loadedDate === date
  const targets = targetsFor(profile, ana, measure)
  const totalKcal = meals.reduce((s, r) => s + r.kcal, 0)
  const totalProtein = meals.reduce((s, r) => s + r.protein, 0)
  // Sonraki ölçüm tarihi kurala bağlı (date.ts). Kart: bugün ya da tam ölçüm günü ve henüz geldiyse.
  const today = todayStr()
  const next = nextMeasureDate(lastMeasure, profile?.measure_weekday ?? 1, today)
  const showMeasureDay = ready && measureLoaded && !hasMeasure && date >= next && (date === today || date === next)
  const lateDays = daysBetween(next, today)
  const measureTitle =
    date === today ? (lateDays > 0 ? `Ölçüm ${lateDays} gün gecikti` : 'Bugün ölçüm günü') : 'Ölçüm günü'

  return (
    <>
      <div className="datebar">
        <button onClick={() => changeDate(addDays(date, -1))} aria-label="Önceki gün">‹</button>
        <input type="date" value={date} onChange={(e) => e.target.value && changeDate(e.target.value)} />
        <button onClick={() => changeDate(addDays(date, 1))} aria-label="Sonraki gün">›</button>
      </div>
      <p className="muted center">{formatDate(date, true)}</p>

      <section className="card">
        <h2>Kilo</h2>
        {error && <p className="error">{error}</p>}
        {!ready ? (
          <p className="muted">Yükleniyor…</p>
        ) : weightFailed ? (
          <button onClick={load}>Tekrar dene</button>
        ) : weight && !editing ? (
          <>
            <p className="big">{formatKg(weight.kg)} kg</p>
            {ana != null && (
              <p className="muted">
                <small>
                  Ana kilo {fmt(ana)} kg
                  {profile?.goal_kg != null && ` · Hedefe ${fmt(Math.abs(profile.goal_kg - ana))} kg`}
                </small>
              </p>
            )}
            {weight.note && <p className="muted">{weight.note}</p>}
            <button onClick={() => setEditing(true)}>Düzenle</button>
          </>
        ) : (
          <WeightForm key={`${date}-${weight?.id ?? 'yeni'}`} date={date} initialKg={weight?.kg} initialNote={weight?.note} onSaved={load} />
        )}
      </section>

      <section className="card">
        <h2>Yemek</h2>
        {!ready ? (
          <p className="muted">Yükleniyor…</p>
        ) : mealError ? (
          <>
            <p className="error">{mealError}</p>
            <button onClick={load}>Tekrar dene</button>
          </>
        ) : meals.length === 0 ? (
          <>
            <p className="muted">Henüz yemek girilmedi</p>
            <Link to={`/yemek?tarih=${date}`}>Yemek ekle</Link>
          </>
        ) : (
          <>
            <p className="stat-line">
              {fmt(totalKcal, 0)}{targets.kcal != null && ` / ${fmt(targets.kcal, 0)}`} kcal
            </p>
            {targets.kcal != null ? (
              <Progress thin value={totalKcal} target={targets.kcal} label="Kalori" />
            ) : (
              !measure.ready && <p className="muted"><small>Keşif dönemi: {measure.logged}/{measure.needLogged} gün · {measure.weighIns}/{measure.needWeighIns} tartı</small></p>
            )}
            <p className="stat-line">
              Protein {fmt(totalProtein, 0)}{targets.protein != null && ` / ${fmt(targets.protein, 0)}`} g
            </p>
            <Progress thin value={totalProtein} target={targets.protein} label="Protein" />
            <ul className="list">
              {[...new Set(meals.map((r) => r.meal))].sort((a, b) => a - b).map((n) => (
                <li key={n}>
                  <span>{mealLabel(n)}</span>
                  <span className="muted">{fmt(meals.filter((r) => r.meal === n).reduce((s, r) => s + r.kcal, 0), 0)} kcal</span>
                </li>
              ))}
            </ul>
            <Link to={`/yemek?tarih=${date}`}>Yemeği düzenle</Link>
          </>
        )}
      </section>

      <section className="card">
        <h2>Spor</h2>
        {!ready ? (
          <p className="muted">Yükleniyor…</p>
        ) : sportError && stravaConnected !== false ? (
          <>
            <p className="error">{sportError}</p>
            <button onClick={load}>Tekrar dene</button>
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
        ) : stravaConnected === false ? (
          <Link to="/spor">Strava'yı bağla</Link>
        ) : (
          <p className="muted">Bu gün aktivite yok</p>
        )}
      </section>

      <section className="card">
        <h2>Çalışma</h2>
        {!ready ? (
          <p className="muted">Yükleniyor…</p>
        ) : studyError ? (
          <>
            <p className="error">{studyError}</p>
            <button onClick={load}>Tekrar dene</button>
          </>
        ) : studies.length === 0 && !review && readings.length === 0 ? (
          <>
            <p className="muted">Bu gün çalışma yok</p>
            <Link to="/calisma">Çalışma sayfası</Link>
          </>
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
        <section className="card">
          <h2>{measureTitle}</h2>
          <Link to={`/vucut?sekme=olculer&tarih=${date}`}>Ölçüleri gir</Link>
        </section>
      )}
    </>
  )
}
