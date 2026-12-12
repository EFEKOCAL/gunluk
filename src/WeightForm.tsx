import { useEffect, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { todayStr } from './date'
import { toInput } from './format'
import { useSelectedDate } from './selectedDate'
import { WEIGHTS_KEY } from './data/weights'

type Props = {
  date?: string // verilirse tarih alanı gizlenir
  initialKg?: number
  initialNote?: string | null
  withNote?: boolean
  inline?: boolean // tek satır: [ 72,5 ] kg  Kaydet  (not "Not ekle" ile açılır)
  onSaved?: () => void
}

// Kilo girişi: aynı güne tekrar giriş üzerine yazar (upsert). Gelecek tarih girilemez.
export default function WeightForm({ date, initialKg, initialNote, withNote = true, inline = false, onSaved }: Props) {
  const qc = useQueryClient()
  const { date: selected } = useSelectedDate()
  const [d, setD] = useState(date ?? selected)
  useEffect(() => setD(selected), [selected]) // ortak gün değişince form tarihi eşlenir
  const [kg, setKg] = useState(toInput(initialKg))
  const [note, setNote] = useState(initialNote ?? '')
  const [noteOpen, setNoteOpen] = useState(Boolean(initialNote))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const value = Number(kg.replace(',', '.'))
    if (!(value > 20 && value < 400)) return setError('Kilo 20 ile 400 arasında olmalı.')
    const day = date ?? d
    if (day > todayStr()) return setError('Gelecek bir tarihe kayıt girilemez.')
    setBusy(true)
    setError('')
    const { error } = await supabase
      .from('weights')
      .upsert({ date: day, kg: value, note: note.trim() || null }, { onConflict: 'user_id,date' })
    setBusy(false)
    if (error) return setError('Kaydedilemedi: ' + error.message)
    if (!initialKg) setKg('')
    setNote('')
    qc.invalidateQueries({ queryKey: WEIGHTS_KEY })
    onSaved?.()
  }

  if (inline) {
    return (
      <form className="form" onSubmit={submit}>
        <div className="inlinekg">
          <input inputMode="decimal" required aria-label="Kilo (kg)" placeholder="72,5" value={kg} onChange={(e) => setKg(e.target.value)} />
          <span className="muted">kg</span>
          <button className="primary" disabled={busy}>Kaydet</button>
          {withNote && !noteOpen && <button type="button" className="linkbtn" onClick={() => setNoteOpen(true)}>Not ekle</button>}
        </div>
        {withNote && noteOpen && <input aria-label="Not" placeholder="Not" value={note} onChange={(e) => setNote(e.target.value)} />}
        {error && <p className="error">{error}</p>}
      </form>
    )
  }

  return (
    <form className="form" onSubmit={submit}>
      {date === undefined && (
        <label>Tarih
          <input type="date" required max={todayStr()} value={d} onChange={(e) => setD(e.target.value)} />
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
