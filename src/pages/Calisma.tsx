import { useSearchParams } from 'react-router-dom'
import CalismaGiris from './study/CalismaGiris'
import Kitaplar from './study/Kitaplar'
import Durum from './study/Durum'
import { KaynakYeri } from './study/KaynakFrame'

// Giriş ekranı sorgusuz açılır; bölümler ?sekme=durum | kitaplar | kaynaklar ile. Üst çubuk girişe geri döndürür (App).
// Kendine Gel'in ekranları (blok, geçmiş, program…) /calisma/odak?ekran=… ile açılır (study/Odak.tsx).
// Ders kaynakları: anlatımlar, haritalar ve tekrar kartları (public/kalici) aynı yerde açılır; iframe'i
// App'teki KaynakFrame tutar (başka sayfaya geçince kaldığı yer kapanmasın).
export default function Calisma() {
  const [params] = useSearchParams()
  switch (params.get('sekme')) {
    case 'kitaplar': return <Kitaplar />
    case 'durum': return <Durum />
    case 'kaynaklar': return <KaynakYeri />
    default: return <CalismaGiris />
  }
}
