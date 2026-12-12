import { useSearchParams } from 'react-router-dom'
import Dersler from './study/Dersler'
import Kitaplar from './study/Kitaplar'

// Sekme seçimi ?sekme=kitaplar sorgusuyla tutulur (yoksa Dersler).
export default function Calisma() {
  const [params, setParams] = useSearchParams()
  const books = params.get('sekme') === 'kitaplar'

  return (
    <>
      <div className="ranges">
        <button className={!books ? 'active' : ''} onClick={() => setParams({})}>Dersler</button>
        <button className={books ? 'active' : ''} onClick={() => setParams({ sekme: 'kitaplar' })}>Kitaplar</button>
      </div>
      {books ? <Kitaplar /> : <Dersler />}
    </>
  )
}
