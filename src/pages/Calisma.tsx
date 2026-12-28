import { Navigate, useSearchParams } from 'react-router-dom'
import CalismaGiris from './study/CalismaGiris'
import MisafirCalisma from './study/MisafirCalisma'
import Durum from './study/Durum'
import { useGuest } from '../data/local'

// Giriş ekranı sorgusuz açılır; ders durumu ?sekme=durum ile. Üst çubuk girişe geri döndürür (App).
// Kendine Gel'in ekranları (blok, geçmiş, program…) /calisma/odak?ekran=… ile açılır (study/OdakFrame.tsx).
// Ders kaynakları ayrı sayfadır: /dersler (study/KaynakFrame.tsx). Misafirde yalnızca blok ve geçmiş vardır.
export default function Calisma() {
  const [params] = useSearchParams()
  const guest = useGuest()
  const sekme = params.get('sekme')
  if (sekme === 'kitaplar') return <Navigate to="/okuma" replace /> // eski adres
  if (sekme === 'kaynaklar') return <Navigate to="/dersler" replace /> // eski adres
  if (guest) return sekme ? <Navigate to="/calisma" replace /> : <MisafirCalisma />
  switch (sekme) {
    case 'durum': return <Durum />
    default: return <CalismaGiris />
  }
}
