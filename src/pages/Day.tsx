import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase, type Weight } from '../supabase'
import { addDays, formatDate, formatKg, todayStr } from '../date'
import WeightForm from '../WeightForm'

export default function Day() {
  const [date, setDate] = useState(todayStr())
  const [weight, setWeight] = useState<Weight | null>(null)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [loadedDate, setLoadedDate] = useState<string | null>(null)
  const current = useRef(date)
  current.current = date

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('weights').select('id,date,kg,note').eq('date', date).maybeSingle()
    if (current.current !== date) return // bu arada gün değişti, eski yanıtı at
    setError(error ? 'Yüklenemedi: ' + error.message : '')
    setWeight(data)
    setEditing(false)
    setLoadedDate(date)
  }, [date])

  useEffect(() => {
    load()
  }, [load])

  const ready = loadedDate === date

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
            {weight.note && <p className="muted">{weight.note}</p>}
            <button onClick={() => setEditing(true)}>Düzenle</button>
          </>
        ) : (
          <WeightForm key={`${date}-${weight?.id ?? 'yeni'}`} date={date} initialKg={weight?.kg} initialNote={weight?.note} onSaved={load} />
        )}
      </section>
    </>
  )
}
