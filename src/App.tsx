import { Suspense, lazy, useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { configured, supabase } from './supabase'
import Day from './pages/Day'
import { handleStravaReturn } from './stravaReturn'
import ErrorBoundary from './components/ErrorBoundary'
import GuestTransfer from './components/GuestTransfer'
import { setGuest, useGuest, useOrnek } from './data/local'
import { clearMirror, setOfflineUser, storedSession } from './data/offline'
import { kimlikKur } from './data/ornek'
import Karsilama from './pages/Karsilama'
import OrnekBandi from './components/OrnekBandi'
import SabahKapisi from './components/SabahEkrani'
import OfflineBar from './components/OfflineBar'
import Dersler, { KaynakFrame } from './pages/study/KaynakFrame'
import OdakFrame from './pages/study/OdakFrame'
import BlokCipi from './components/BlokCipi'
import Ikon from './components/Ikon'
import { KENDINE_GEL_URL } from './study'

// Gün ve Giriş dışındaki sayfalar ilk açılışta yüklenmez (özellikle grafik kütüphanesi).
const Vucut = lazy(() => import('./pages/Vucut'))
const Profil = lazy(() => import('./pages/Profil'))
const NasilCalisir = lazy(() => import('./pages/nasil/NasilCalisir'))
const FoodPage = lazy(() => import('./pages/food/FoodPage'))
const MyFoods = lazy(() => import('./pages/food/MyFoods'))
const Hedefler = lazy(() => import('./pages/Hedefler'))
const Hafta = lazy(() => import('./pages/Hafta'))
const Takvim = lazy(() => import('./pages/Takvim'))
const Spor = lazy(() => import('./pages/Spor'))
const GymDefteri = lazy(() => import('./pages/GymDefteri'))
const Calisma = lazy(() => import('./pages/Calisma'))
const BookDetail = lazy(() => import('./pages/okuma/BookDetail'))
const Okuma = lazy(() => import('./pages/okuma/Okuma'))

// Okuma eskiden Çalışma'nın altındaydı: eski bağlantılar yeni yerine gider.
const EskiKitap = () => <Navigate to={`/okuma/kitap/${useParams().id}`} replace />

// Alt gezinmedeki "Çalışma" son açık Çalışma adresine döner (uygulama yeniden açılınca da).
const CALISMA_YERI = 'gunluk.calismaYeri'
function sonCalisma() {
  try {
    const v = localStorage.getItem(CALISMA_YERI)
    if (v?.startsWith('/calisma') && !/kitap|kaynaklar/.test(v)) return v // kitaplar /okuma'da, ders kaynakları /dersler'de
  } catch { /* depolama kapalı */ }
  return '/calisma'
}

// Üst çubuğun başlığı. geri varsa başlık bir üst sayfaya dönen bağlantıdır.
// Gömülü ekranlar (Odak, geçmiş) kendi başlığını taşır; orada yalnızca "Çalışma"ya dönülür.
function baslik(pathname: string, search: string): { ad: string; geri?: string } {
  const sekme = new URLSearchParams(search).get('sekme')
  if (pathname === '/calisma' && sekme === 'durum') return { ad: 'Ders durumu', geri: '/calisma' }
  if (pathname === '/calisma' && sekme) return { ad: 'Çalışma', geri: '/calisma' }
  if (pathname.startsWith('/okuma/')) return { ad: 'Okuma', geri: '/okuma' }
  if (pathname.startsWith('/calisma/')) return { ad: 'Çalışma', geri: '/calisma' }
  return ({
    '/vucut': { ad: 'Vücut' }, '/yemek': { ad: 'Yemek' }, '/spor': { ad: 'Spor' }, '/spor/gym': { ad: 'Gym defteri', geri: '/spor?sekme=bugun' }, '/calisma': { ad: 'Çalışma' }, '/dersler': { ad: 'Dersler' }, '/okuma': { ad: 'Okuma' },
    '/yemek/besinler': { ad: 'Yemek', geri: '/yemek' }, '/hafta': { ad: 'Haftalık özet', geri: '/' }, '/hedefler': { ad: 'Hedefler', geri: '/' },
    '/takvim': { ad: 'Takvim' }, '/profil': { ad: 'Profil' }, '/profil/nasil-calisiyor': { ad: 'Profil', geri: '/profil' },
  } as Record<string, { ad: string; geri?: string }>)[pathname] ?? { ad: 'Günlük' }
}

export default function App() {
  // Saklı oturum varsa beklemeden açılır (çevrimdışıyken auth kütüphanesi yenilemeyi ~20 sn dener).
  const [session, setSession] = useState<Session | null | undefined>(() => {
    const s = storedSession()
    kimlikKur(s?.user.id ?? null) // iframe'ler açılmadan önce: misafir, çıkış yapan hesabın kayıtlarını görmesin
    return s ?? undefined
  })
  const [karsila, setKarsila] = useState(false) // giriş yok ve misafir seçimi yapılmamış
  const navigate = useNavigate()
  const loggedIn = Boolean(session)
  const guest = useGuest()
  const ornek = useOrnek()
  const { pathname, search } = useLocation()
  const ust = baslik(pathname, search)
  const calismada = pathname === '/calisma' || pathname.startsWith('/calisma/')
  // Odak sorgusuz hatırlanır: blok formu yeniden dolmasın.
  const calismaYeri = calismada ? (pathname === '/calisma/odak' ? pathname : pathname + search) : null

  useEffect(() => {
    if (!calismaYeri) return
    try { localStorage.setItem(CALISMA_YERI, calismaYeri) } catch { /* depolama kapalı */ }
  }, [calismaYeri])

  // Strava yetki sayfasından dönüş (?code=…&state=strava): oturum hazırken işle, Spor'a git.
  useEffect(() => {
    if (loggedIn && handleStravaReturn()) navigate('/spor', { replace: true })
  }, [loggedIn, navigate])

  useEffect(() => {
    if (!configured) return
    // onAuthStateChange ilk olarak INITIAL_SESSION yayınlar; ayrıca getSession gerekmez.
    let last: string | null = storedSession()?.user.id ?? null
    if (last) { setGuest(false); setOfflineUser(last) }
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      // Çevrimdışı açılışta oturum yenilenemezse s null gelir ama oturum tarayıcıda durur: o zaman çıkış sayılmaz.
      const eff = s ?? (e === 'SIGNED_OUT' ? null : storedSession())
      if (e === 'SIGNED_OUT' && last) clearMirror(last) // çıkışta cihazdaki kopya silinir (gönderilmemiş kayıtlar kalır)
      last = eff?.user.id ?? null
      const mod = kimlikKur(last)
      setKarsila(mod === 'karsilama')
      setGuest(!eff, mod === 'ornek') // oturum yoksa misafir modu; mod değişince önbellek temizlenir (veri cihazda kalır, giriş sonrası aktarma sorulur)
      setOfflineUser(last)
      setSession(eff)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configured) {
    return <p className="center error">Supabase ayarları eksik: VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY tanımlanmalı.</p>
  }
  if (session === undefined) return <p className="center muted">Yükleniyor…</p>
  if (karsila && !loggedIn) return <Karsilama />

  return (
    <div className="app">
      <header className="topbar">
        {ust.geri ? <Link to={ust.geri} className="ust-geri"><Ikon ad="geri" /><strong>{ust.ad}</strong></Link> : <strong>{ust.ad}</strong>}
        <span>
          <BlokCipi yol={pathname} misafir={guest} />
          {pathname === '/calisma/odak' && <a href={KENDINE_GEL_URL} target="_blank" rel="noopener noreferrer" aria-label="Odak'ı yeni sekmede aç" title="Yeni sekmede aç"><Ikon ad="disari" /></a>}
          {guest && <NavLink to="/profil" className="guest-chip">{ornek ? 'Örnek' : 'Misafir'}</NavLink>}
          <NavLink to="/takvim" aria-label="Takvim" title="Takvim"><Ikon ad="program" /></NavLink>
          <NavLink to="/profil" aria-label="Profil" title="Profil"><Ikon ad="profil" /></NavLink>
        </span>
      </header>
      <main>
        {loggedIn && !guest && <OfflineBar />}
        {guest && <OrnekBandi yol={pathname} />}
        <ErrorBoundary>
        <Suspense fallback={<p className="muted center">Yükleniyor…</p>}>
          <Routes>
            <Route path="/" element={<Day />} />
            <Route path="/vucut" element={<Vucut />} />
            <Route path="/yemek" element={<FoodPage />} />
            <Route path="/yemek/besinler" element={<MyFoods />} />
            <Route path="/spor" element={<Spor />} />
            <Route path="/spor/gym" element={<GymDefteri />} />
            <Route path="/calisma" element={<Calisma />} />
            <Route path="/calisma/kalici" element={<Navigate to="/dersler" replace />} />
            <Route path="/calisma/odak" element={null} /> {/* ekranı OdakFrame çizer */}
            <Route path="/dersler" element={<Dersler />} />
            <Route path="/calisma/kitap/:id" element={<EskiKitap />} />
            <Route path="/okuma" element={<Okuma />} />
            <Route path="/okuma/kitap/:id" element={<BookDetail />} />
            <Route path="/hafta" element={<Hafta />} />
            <Route path="/takvim" element={<Takvim />} />
            <Route path="/hedefler" element={<Hedefler />} />
            <Route path="/profil" element={<Profil />} />
            <Route path="/profil/nasil-calisiyor" element={<NasilCalisir />} />
            <Route path="/kilo" element={<Navigate to="/vucut" replace />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
      <KaynakFrame key={'kaynak' + (session?.user.id ?? 'misafir')} />
      <OdakFrame key={'odak' + (session?.user.id ?? 'misafir')} />
      <nav className="bottomnav" aria-label="Bölümler">
        <NavLink to="/" end><Ikon ad="gun" />Gün</NavLink>
        <NavLink to="/vucut"><Ikon ad="vucut" />Vücut</NavLink>
        <NavLink to="/yemek"><Ikon ad="yemek" />Yemek</NavLink>
        <NavLink to="/spor"><Ikon ad="spor" />Spor</NavLink>
        {/* NavLink değil: hedef bir alt adresken de /calisma altındaki her sayfada seçili görünsün. Çalışma'dayken dokununca girişe döner. */}
        <Link to={calismada ? '/calisma' : sonCalisma()} className={calismada ? 'active' : undefined} aria-current={calismada ? 'page' : undefined}><Ikon ad="sayac" />Çalışma</Link>
        {!guest && <NavLink to="/dersler"><Ikon ad="calisma" />Dersler</NavLink>}
        <NavLink to="/okuma"><Ikon ad="kitap" />Okuma</NavLink>
      </nav>
      <SabahKapisi key={'sabah' + (session?.user.id ?? 'misafir')} />
      {loggedIn && <GuestTransfer />}
    </div>
  )
}
