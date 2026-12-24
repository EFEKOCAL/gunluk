import { useState } from 'react'
import { SLEEP_NEED, wakeGoal, type WakePlan } from '../checkin'
import { fmtClock, toMin } from '../sleep'
import { addDays } from '../date'

// Kademeli kalkış: hedef her gün 30 dk öne gelir, yatış ondan hesaplanır. Plan bu cihazda durur (PusulaCard).
export default function KalkisPlani({ today, plan, lastWake, loggedToday, onChange }: {
  today: string; plan: WakePlan | null; lastWake: number | null; loggedToday: boolean; onChange: (p: WakePlan | null) => void
}) {
  const [from, setFrom] = useState(() => fmtClock(lastWake ?? 9 * 60))
  const [to, setTo] = useState('07:00')
  // Gece ve sabaha karşı, kalkış yazılmadıysa önümüzdeki kalkış bugünküdür.
  const isToday = new Date().getHours() < 8 && !loggedToday

  if (plan) {
    const goal = wakeGoal(plan, isToday ? today : addDays(today, 1), lastWake)
    return (
      <div className="emptyrow" style={{ marginTop: '.5rem' }}>
        <div>
          <p style={{ margin: 0 }}>{isToday ? 'Bugün' : 'Yarın'} kalkış <strong>{fmtClock(goal)}</strong> · yatış {fmtClock(goal - SLEEP_NEED)}</p>
          <p className="muted" style={{ margin: 0 }}><small>
            {goal > plan.to ? `Her gün 30 dk öne, hedef ${fmtClock(plan.to)}. ` : 'Hedef saatindesin, hafta sonu da aynı kalsın. '}
            Uykun gelmediyse zorlama, kalkışı koru. Kalkınca dışarı çık.
          </small></p>
        </div>
        <button type="button" className="small" onClick={() => onChange(null)}>Planı bırak</button>
      </div>
    )
  }
  return (
    <details style={{ marginTop: '.5rem' }}>
      <summary>Kalkışı öne çek</summary>
      <form
        className="emptyrow"
        style={{ justifyContent: 'flex-start', marginTop: '.5rem' }}
        onSubmit={(e) => { e.preventDefault(); onChange({ from: toMin(from), to: toMin(to), start: isToday ? today : addDays(today, 1) }) }}
      >
        <label>Şimdiki kalkış<input type="time" required value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>İstediğin kalkış<input type="time" required value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className="primary small">Planı başlat</button>
      </form>
    </details>
  )
}
