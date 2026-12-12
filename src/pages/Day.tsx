import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, type Weight } from '../supabase'
import { addDays, daysBetween, formatDate, formatKg, nextMeasureDate, todayStr } from '../date'
import { computeTrend, trendAt } from '../trend'
import { fmt } from '../format'
import WeightForm from '../WeightForm'
import { loadProfile, type Profile } from '../profile'
import { targetsFor } from '../nutrition'
import Progress from '../Progress'
import { mealLabel } from './food/foodData'

export default function Day() {
  const [date, setDate] = useState(todayStr())
  const [weight, setWeight] = useState<Weight | null>(null)
  const [ana, setAna] = useState<number | null>(null) // o tarihe kadarki ana kilo
  const [hasMeasure, setHasMeasure] = useState(false)
  const [lastMeasure, setLastMeasure] = useState<string | null>(null) // genel en son ölçüm tarihi
  const [measureLoaded, setMeasureLoaded] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [meals, setMeals] = useState<{ meal: number; kcal: number; protein: number }[]>([])
  const [mealError, setMealError] = useState('')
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
    const [w, m, lm, me] = await Promise.all([
      supabase.from('weights').select('id,date,kg,note').lte('date', d).order('date', { ascending: true }),
      supabase.from('measurements').select('id').eq('date', d).maybeSingle(),
      supabase.from('measurements').select('date').order('date', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('meal_entries').select('meal,kcal,protein').eq('date', d),
    ])
    if (reqId.current !== id) return // daha yeni bir istek başladı, eski yanıtı at
    const err = w.error ?? m.error ?? lm.error
    setError(err ? 'Yüklenemedi: ' + err.message : '')
    setMealError(me.error ? 'Yemek yüklenemedi: ' + me.error.message : '')
    setWeightFailed(Boolean(w.error))
    const rows = (w.data ?? []).map((r) => ({ ...r, kg: Number(r.kg) }))
    const last = rows[rows.length - 1]
    setWeight(last && last.date === d ? last : null)
    setAna(trendAt(computeTrend(rows), d))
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

  const ready = loadedDate === date
  const targets = targetsFor(profile, ana)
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
            <Progress thin value={totalKcal} target={targets.kcal} label="Kalori" />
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

      {showMeasureDay && (
        <section className="card">
          <h2>{measureTitle}</h2>
          <Link to={`/vucut?sekme=olculer&tarih=${date}`}>Ölçüleri gir</Link>
        </section>
      )}
    </>
  )
}
