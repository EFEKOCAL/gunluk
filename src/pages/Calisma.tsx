import { Link, useSearchParams } from 'react-router-dom'
import Kitaplar from './study/Kitaplar'
import Durum from './study/Durum'
import InlineFrame from './study/InlineFrame'
import { KENDINE_GEL_URL } from '../study'

// Sekme seçimi ?sekme=kitaplar ya da ?sekme=durum sorgusuyla tutulur (yoksa Dersler).
// Dersler: Kendine Gel doğrudan sayfanın içinde, Geçmiş ekranıyla açılır; bloklar oradan başlatılır.
export default function Calisma() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('sekme')
  const books = tab === 'kitaplar'
  const status = tab === 'durum'

  return (
    <>
      <div className="ranges">
        <button className={!books && !status ? 'active' : ''} onClick={() => setParams({})}>Dersler</button>
        <button className={status ? 'active' : ''} onClick={() => setParams({ sekme: 'durum' })}>Durum</button>
        <button className={books ? 'active' : ''} onClick={() => setParams({ sekme: 'kitaplar' })}>Kitaplar</button>
        {!books && !status && <Link to="/calisma/kalici" style={{ marginLeft: 'auto', alignSelf: 'center' }}>Tekrar (Kalıcı) →</Link>}
      </div>
      {books ? <Kitaplar /> : status ? <Durum /> : <InlineFrame url={KENDINE_GEL_URL + '#/gecmis'} title="Odak" />}
    </>
  )
}
