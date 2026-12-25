import { Suspense, lazy, useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { configured, supabase } from './supabase'
import Day from './pages/Day'
import { handleStravaReturn } from './stravaReturn'
import ErrorBoundary from './components/ErrorBoundary'
import GuestTransfer from './components/GuestTransfer'
import { setGuest, useGuest } from './data/local'
import { clearMirror, setOfflineUser, storedSession } from './data/offline'
import { kimligeGec } from './data/cihazKaydi'
import OfflineBar from './components/OfflineBar'
import KaynakFrame from './pages/study/KaynakFrame'

// Gün ve Giriş dışındaki sayfalar ilk açılışta yüklenmez (özellikle grafik kütüphanesi).
const Vucut = lazy(() => import('./pages/Vucut'))
const Profil = lazy(() => import('./pages/Profil'))
const NasilCalisir = lazy(() => import('./pages/nasil/NasilCalisir'))
const FoodPage = lazy(() => import('./pages/food/FoodPage'))
const MyFoods = lazy(() => import('./pages/food/MyFoods'))
const Hedefler = lazy(() => import('./pages/Hedefler'))
const Hafta = lazy(() => import('./pages/Hafta'))
const Spor = lazy(() => import('./pages/Spor'))
const Calisma = lazy(() => import('./pages/Calisma'))
const Odak = lazy(() => import('./pages/study/Odak'))
const BookDetail = lazy(() => import('./pages/study/BookDetail'))

// Alt gezinmedeki "Çalışma" son açık Çalışma adresine döner (uygulama yeniden açılınca da).
const CALISMA_YERI = 'gunluk.calismaYeri'
function sonCalisma() {
  try {
    const v = localStorage.getItem(CALISMA_YERI)
    if (v?.startsWith('/calisma')) return v
  } catch { /* depolama kapalı */ }
  return '/calisma'
}

export default function App() {
  // Saklı oturum varsa beklemeden açılır (çevrimdışıyken auth kütüphanesi yenilemeyi ~20 sn dener).
  const [session, setSession] = useState<Session | null | undefined>(() => {
    const s = storedSession()
    kimligeGec(s?.user.id ?? null) // iframe'ler açılmadan önce: misafir, çıkış yapan hesabın kayıtlarını görmesin
    return s ?? undefined
  })
  const navigate = useNavigate()
  const loggedIn = Boolean(session)
  const guest = useGuest()
  const { pathname, search } = useLocation()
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
      kimligeGec(last)
      setGuest(!eff) // oturum yoksa misafir modu; mod değişince önbellek temizlenir (veri cihazda kalır, giriş sonrası aktarma sorulur)
      setOfflineUser(last)
      setSession(eff)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configured) {
    return <p className="center error">Supabase ayarları eksik: VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY tanımlanmalı.</p>
  }
  if (session === undefined) return <p className="center muted">Yükleniyor…</p>

  return (
    <div className="app">
      <header className="topbar">
        <strong>Günlük</strong>
        <span>
          {guest && <NavLink to="/profil" className="guest-chip">Misafir</NavLink>}
          <NavLink to="/profil">Profil</NavLink>
        </span>
      </header>
      <main>
        {loggedIn && !guest && <OfflineBar />}
        <ErrorBoundary>
        <Suspense fallback={<p className="muted center">Yükleniyor…</p>}>
          <Routes>
            <Route path="/" element={<Day />} />
            <Route path="/vucut" element={<Vucut />} />
            <Route path="/yemek" element={<FoodPage />} />
            <Route path="/yemek/besinler" element={<MyFoods />} />
            <Route path="/spor" element={<Spor />} />
            <Route path="/calisma" element={<Calisma />} />
            <Route path="/calisma/kalici" element={<Navigate to="/calisma?sekme=kaynaklar" replace />} />
            <Route path="/calisma/odak" element={<Odak />} />
            <Route path="/calisma/kitap/:id" element={<BookDetail />} />
            <Route path="/hafta" element={<Hafta />} />
            <Route path="/hedefler" element={<Hedefler />} />
            <Route path="/profil" element={<Profil />} />
            <Route path="/profil/nasil-calisiyor" element={<NasilCalisir />} />
            <Route path="/kilo" element={<Navigate to="/vucut" replace />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
      <KaynakFrame key={session?.user.id ?? 'misafir'} />
      <nav className="bottomnav">
        <NavLink to="/" end>Gün</NavLink>
        <NavLink to="/vucut">Vücut</NavLink>
        <NavLink to="/yemek">Yemek</NavLink>
        <NavLink to="/spor">Spor</NavLink>
        {/* NavLink değil: hedef bir alt adresken de /calisma altındaki her sayfada seçili görünsün. */}
        <Link to={calismaYeri ?? sonCalisma()} className={calismada ? 'active' : undefined} aria-current={calismada ? 'page' : undefined}>Çalışma</Link>
      </nav>
      {loggedIn && <GuestTransfer />}
    </div>
  )
}
