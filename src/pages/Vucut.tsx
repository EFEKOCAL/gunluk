import { useSearchParams } from 'react-router-dom'
import WeightTab from './body/WeightTab'
import MeasureTab from './body/MeasureTab'

// Sekme seçimi ?sekme=olculer sorgusuyla tutulur (yoksa Kilo). ?tarih=YYYY-AA-GG ortak seçili günü ayarlar (selectedDate.tsx);
// ölçü formunun varsayılan tarihi seçili gündür.
export default function Vucut() {
  const [params, setParams] = useSearchParams()
  const measures = params.get('sekme') === 'olculer'

  return (
    <div className="vucut genis">
      <div className="ranges vucut-sekme">
        <button className={!measures ? 'active' : ''} onClick={() => setParams({})}>Kilo</button>
        <button className={measures ? 'active' : ''} onClick={() => setParams({ sekme: 'olculer' })}>Ölçüler</button>
      </div>
      <div className={measures ? 'olcu-izgara' : 'kilo-izgara'}>{measures ? <MeasureTab /> : <WeightTab />}</div>
    </div>
  )
}
