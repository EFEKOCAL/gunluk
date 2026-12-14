import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { addDays } from '../date'
import { suspectYesterday } from '../nutrition'
import { INTAKE_KEY, setDayIncomplete } from '../data/intake'

const KEY = 'eksik-kayit-kapali'
const kapali = (d: string): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] }
}

// Dünün yemek kaydı olağandan çok düşükse sorar. Yalnızca bugünün sayfasında gösterilir.
export default function EksikKayit({ days, today }: { days: { date: string; kcal: number; incomplete?: boolean }[]; today: string }) {
  const qc = useQueryClient()
  const [gizli, setGizli] = useState(() => kapali(today).includes(addDays(today, -1)))
  const [error, setError] = useState('')
  const s = suspectYesterday(days, today)
  if (!s || gizli) return null
  const y = addDays(today, -1)

  async function evet() {
    const e = await setDayIncomplete(y, true)
    if (e) return setError('İşaret kaydedilemedi: ' + e)
    qc.invalidateQueries({ queryKey: INTAKE_KEY })
  }
  function hayir() {
    try { localStorage.setItem(KEY, JSON.stringify([...kapali(today), y].slice(-60))) } catch { /* depolama kapalı */ }
    setGizli(true)
  }

  return (
    <section className="card compact">
      <p style={{ margin: 0 }}>
        Dün {Math.round(s.kcal).toLocaleString('tr-TR')} kcal kaydedildi, genelde ~{(Math.round(s.usual / 10) * 10).toLocaleString('tr-TR')}. Kayıt eksik mi?
      </p>
      {error && <p className="error">{error}</p>}
      <div className="emptyrow" style={{ marginTop: '.5rem', justifyContent: 'flex-start', gap: '.5rem' }}>
        <button className="small" onClick={evet}>Evet, eksik</button>
        <button className="small" onClick={hayir}>Hayır, doğru</button>
      </div>
    </section>
  )
}
