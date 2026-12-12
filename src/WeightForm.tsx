import { useState, type FormEvent } from 'react'
import { supabase } from './supabase'
import { todayStr } from './date'

type Props = {
  date?: string // verilirse tarih alanı gizlenir
  initialKg?: number
  initialNote?: string | null
  withNote?: boolean
  onSaved: () => void
}

// Kilo girişi: aynı güne tekrar giriş üzerine yazar (upsert).
export default function WeightForm({ date, initialKg, initialNote, withNote = true, onSaved }: Props) {
  const [d, setD] = useState(date ?? todayStr())
  const [kg, setKg] = useState(initialKg != null ? String(initialKg) : '')
  const [note, setNote] = useState(initialNote ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = Number(kg.replace(',', '.'))
    if (!(value > 20 && value < 400)) return setError('Kilo 20 ile 400 arasında olmalı.')
    setBusy(true)
    setError('')
    const { error } = await supabase
      .from('weights')
      .upsert({ date: date ?? d, kg: value, note: note.trim() || null }, { onConflict: 'user_id,date' })
    setBusy(false)
    if (error) return setError('Kaydedilemedi: ' + error.message)
    if (!initialKg) setKg('')
    setNote('')
    onSaved()
  }

  return (
    <form className="form" onSubmit={submit}>
      {date === undefined && (
        <label>Tarih
          <input type="date" required value={d} onChange={(e) => setD(e.target.value)} />
        </label>
      )}
      <label>Kilo (kg)
        <input inputMode="decimal" required placeholder="72,5" value={kg} onChange={(e) => setKg(e.target.value)} />
      </label>
      {withNote && (
        <label>Not (isteğe bağlı)
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy}>Kaydet</button>
    </form>
  )
}
