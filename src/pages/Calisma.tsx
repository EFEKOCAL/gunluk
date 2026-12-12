import { Link, useSearchParams } from 'react-router-dom'
import Kitaplar from './study/Kitaplar'
import InlineFrame from './study/InlineFrame'
import { KENDINE_GEL_URL } from '../study'

// Sekme seçimi ?sekme=kitaplar sorgusuyla tutulur (yoksa Dersler).
// Dersler: Kendine Gel doğrudan sayfanın içinde, Geçmiş ekranıyla açılır; bloklar oradan başlatılır.
export default function Calisma() {
  const [params, setParams] = useSearchParams()
  const books = params.get('sekme') === 'kitaplar'

  return (
    <>
      <div className="ranges">
        <button className={!books ? 'active' : ''} onClick={() => setParams({})}>Dersler</button>
        <button className={books ? 'active' : ''} onClick={() => setParams({ sekme: 'kitaplar' })}>Kitaplar</button>
        {!books && <Link to="/calisma/kalici" style={{ marginLeft: 'auto', alignSelf: 'center' }}>Tekrar (Kalıcı) →</Link>}
      </div>
      {books ? <Kitaplar /> : <InlineFrame url={KENDINE_GEL_URL + '#/gecmis'} title="Kendine Gel" />}
    </>
  )
}
