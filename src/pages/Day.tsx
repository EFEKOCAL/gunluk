import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, type Weight } from '../supabase'
import { addDays, daysBetween, formatDate, formatKg, nextMeasureDate, todayStr } from '../date'
import { computeTrend, trendAt } from '../trend'
import { fmt } from '../format'
import WeightForm from '../WeightForm'
import { loadProfile, type Profile } from '../profile'

export default function Day() {
  const [date, setDate] = useState(todayStr())
  const [weight, setWeight] = useState<Weight | null>(null)
  const [ana, setAna] = useState<number | null>(null) // o tarihe kadarki ana kilo
  const [hasMeasure, setHasMeasure] = useState(false)
  const [lastMeasure, setLastMeasure] = useState<string | null>(null) // genel en son ölçüm tarihi
  const [measureLoaded, setMeasureLoaded] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [loadedDate, setLoadedDate] = useState<string | null>(null)
  const reqId = useRef(0) // her yükleme isteği için artan sayaç; yalnızca sonuncunun yanıtı yazılır

  const load = useCallback(async () => {
    const id = ++reqId.current
    // O tarihe kadarki tüm kilolar: gün kaydı ve ana kilo (trend) için.
    const [w, m, lm] = await Promise.all([
      supabase.from('weights').select('id,date,kg,note').lte('date', date).order('date', { ascending: true }),
      supabase.from('measurements').select('id').eq('date', date).maybeSingle(),
      supabase.from('measurements').select('date').order('date', { ascending: false }).limit(1).maybeSingle(),
    ])
    if (reqId.current !== id) return // daha yeni bir istek başladı, eski yanıtı at
    const err = w.error ?? m.error ?? lm.error
    setError(err ? 'Yüklenemedi: ' + err.message : '')
    const rows = (w.data ?? []).map((r) => ({ ...r, kg: Number(r.kg) }))
    const last = rows[rows.length - 1]
    setWeight(last && last.date === date ? last : null)
    setAna(trendAt(computeTrend(rows), date))
    setHasMeasure(Boolean(m.data))
    setLastMeasure(lm.data?.date ?? null)
    setMeasureLoaded(!lm.error)
    setEditing(false)
    setLoadedDate(date)
  }, [date])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    loadProfile().then((r) => setProfile(r.profile))
  }, [])

  const ready = loadedDate === date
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
        <button onClick={() => setDate(addDays(date, -1))} aria-label="Önceki gün">‹</button>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button onClick={() => setDate(addDays(date, 1))} aria-label="Sonraki gün">›</button>
      </div>
      <p className="muted center">{formatDate(date, true)}</p>

      <section className="card">
        <h2>Kilo</h2>
        {error && <p className="error">{error}</p>}
        {!ready ? (
          <p className="muted">Yükleniyor…</p>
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

      {showMeasureDay && (
        <section className="card">
          <h2>{measureTitle}</h2>
          <Link to={`/vucut?sekme=olculer&tarih=${date}`}>Ölçüleri gir</Link>
        </section>
      )}
    </>
  )
}
