import { useSearchParams } from 'react-router-dom'
import Kitaplar from './study/Kitaplar'
import Durum from './study/Durum'
import InlineFrame from './study/InlineFrame'
import { KaynakYeri } from './study/KaynakFrame'
import { KENDINE_GEL_URL } from '../study'

// Sekme seçimi ?sekme=durum | kitaplar | kaynaklar sorgusuyla tutulur (yoksa Çalışma geçmişi).
// Çalışma geçmişi: Kendine Gel doğrudan sayfanın içinde, Geçmiş ekranıyla açılır; bloklar oradan başlatılır.
// Ders kaynakları: anlatımlar, haritalar ve tekrar kartları (public/kalici) aynı yerde açılır; iframe'i
// App'teki KaynakFrame tutar (başka sayfaya geçince kaldığı yer kapanmasın).
const TABS = [
  { key: null, label: 'Çalışma geçmişi' },
  { key: 'durum', label: 'Durum' },
  { key: 'kitaplar', label: 'Kitaplar' },
  { key: 'kaynaklar', label: 'Ders kaynakları' },
]

export default function Calisma() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.key === params.get('sekme'))?.key ?? null

  return (
    <>
      <div className="ranges tabs4">
        {TABS.map((t) => (
          <button key={t.label} className={t.key === tab ? 'active' : ''} onClick={() => setParams(t.key ? { sekme: t.key } : {})}>{t.label}</button>
        ))}
      </div>
      {tab === 'kitaplar' ? <Kitaplar />
        : tab === 'durum' ? <Durum />
        : tab === 'kaynaklar' ? <KaynakYeri />
        : <InlineFrame key="gecmis" url={KENDINE_GEL_URL + '#/gecmis'} title="Çalışma geçmişi" />}
    </>
  )
}
