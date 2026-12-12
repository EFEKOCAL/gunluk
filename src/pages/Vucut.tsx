import { useSearchParams } from 'react-router-dom'
import { parseDate, toDateStr } from '../date'
import WeightTab from './body/WeightTab'
import MeasureTab from './body/MeasureTab'

// Sekme seçimi ?sekme=olculer sorgusuyla tutulur (yoksa Kilo). ?tarih=YYYY-AA-GG ölçü formunun tarihini belirler.
export default function Vucut() {
  const [params, setParams] = useSearchParams()
  const measures = params.get('sekme') === 'olculer'
  const tarih = params.get('tarih')
  const initialDate = tarih && /^\d{4}-\d{2}-\d{2}$/.test(tarih) && toDateStr(parseDate(tarih)) === tarih ? tarih : undefined

  return (
    <>
      <div className="ranges">
        <button className={!measures ? 'active' : ''} onClick={() => setParams({})}>Kilo</button>
        <button className={measures ? 'active' : ''} onClick={() => setParams({ sekme: 'olculer' })}>Ölçüler</button>
      </div>
      {measures ? <MeasureTab key={initialDate} initialDate={initialDate} /> : <WeightTab />}
    </>
  )
}
