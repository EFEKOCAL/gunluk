// Spor › Bugün: gym defterine giriş ve Strava'dan gelip hareketleri yazılmamış ağırlık seansları.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useGym } from '../data/gym'
import { addDays, formatDate, todayStr } from '../date'
import { fmtDuration } from '../format'
import { bosMu, defteriOlmayan, setSayisi } from '../gym'
import GymOzet from './GymOzet'
import { activityDate, type Activity } from '../strava'

const GECILEN = 'gym_gecilen'
const gecilenOku = (): number[] => {
  try { const v = JSON.parse(localStorage.getItem(GECILEN) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}

export default function GymKarti({ acts }: { acts: Activity[] }) {
  const { data, error } = useGym()
  const [gecilen, setGecilen] = useState(gecilenOku)
  const today = todayStr()
  if (error) return <section className="card"><h2>Gym defteri</h2><p className="error">{error.message}</p></section>
  if (!data) return null
  const dolular = data.filter((g) => !bosMu(g))
  const bugun = dolular.find((g) => g.date === today)
  const son = dolular[0]
  const eksik = defteriOlmayan(acts, data, addDays(today, -14)).filter((a) => !gecilen.includes(a.id))
  const gec = (id: number) => { const v = [...gecilen, id].slice(-50); setGecilen(v); localStorage.setItem(GECILEN, JSON.stringify(v)) }
  return (
    <section className="card">
      <div className="kart-bas"><h2>Gym defteri</h2>{bugun && <span className="muted">bugün {setSayisi(bugun)} set</span>}</div>
      {eksik.slice(0, 3).map((a) => (
        <div key={a.id} className="gym-soru">
          <p>{activityDate(a) === today ? 'Bugün' : formatDate(activityDate(a))} Strava'dan ağırlık seansı geldi{a.moving_time_s ? ` (${fmtDuration(a.moving_time_s)})` : ''}. Hangi hareketleri yaptın?</p>
          <div><Link className="cta secondary" to={`/spor/gym?aktivite=${a.id}`}>Yaz</Link><button className="sessiz" onClick={() => gec(a.id)}>Geç</button></div>
        </div>
      ))}
      {son
        ? <GymOzet hareketler={son.exercises} />
        : <p className="muted" style={{ margin: 0 }}>Salonda yaptığın hareketleri, kilo ve tekrarları buraya yaz.</p>}
      {son && <p className="aciklama">{formatDate(son.date)} · <Link to={`/spor/gym?seans=${son.id}`}>düzenle</Link></p>}
      <Link className="cta secondary" to="/spor/gym">{bugun ? 'Seansa dön' : '+ Gym seansı ekle'}</Link>
    </section>
  )
}
