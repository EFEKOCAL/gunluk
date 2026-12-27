import { Navigate, useSearchParams } from 'react-router-dom'
import CalismaGiris from './study/CalismaGiris'
import MisafirCalisma from './study/MisafirCalisma'
import Durum from './study/Durum'
import { KaynakYeri } from './study/KaynakFrame'
import { useGuest } from '../data/local'

// Giriş ekranı sorgusuz açılır; bölümler ?sekme=durum | kaynaklar ile. Üst çubuk girişe geri döndürür (App).
// Kendine Gel'in ekranları (blok, geçmiş, program…) /calisma/odak?ekran=… ile açılır (study/Odak.tsx).
// Ders kaynakları: anlatımlar, haritalar ve tekrar kartları (public/kalici) aynı yerde açılır; iframe'i
// App'teki KaynakFrame tutar (başka sayfaya geçince kaldığı yer kapanmasın).
// Misafirde yalnızca blok ve geçmiş vardır: ders kaynakları site sahibinin derslerine göre elle hazırlanıyor.
export default function Calisma() {
  const [params] = useSearchParams()
  const guest = useGuest()
  const sekme = params.get('sekme')
  if (sekme === 'kitaplar') return <Navigate to="/okuma" replace /> // eski adres
  if (guest) return sekme ? <Navigate to="/calisma" replace /> : <MisafirCalisma />
  switch (sekme) {
    case 'durum': return <Durum />
    case 'kaynaklar': return <KaynakYeri />
    default: return <CalismaGiris />
  }
}
