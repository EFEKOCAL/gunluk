import { Suspense, lazy, useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { configured, supabase } from './supabase'
import Login from './pages/Login'
import Day from './pages/Day'
import { handleStravaReturn } from './stravaReturn'
import { queryClient } from './data/client'
import ErrorBoundary from './components/ErrorBoundary'

// Gün ve Giriş dışındaki sayfalar ilk açılışta yüklenmez (özellikle grafik kütüphanesi).
const Vucut = lazy(() => import('./pages/Vucut'))
const Profil = lazy(() => import('./pages/Profil'))
const FoodPage = lazy(() => import('./pages/food/FoodPage'))
const MyFoods = lazy(() => import('./pages/food/MyFoods'))
const Spor = lazy(() => import('./pages/Spor'))
const Calisma = lazy(() => import('./pages/Calisma'))
const Kalici = lazy(() => import('./pages/study/Kalici'))
const Odak = lazy(() => import('./pages/study/Odak'))
const BookDetail = lazy(() => import('./pages/study/BookDetail'))

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const navigate = useNavigate()
  const loggedIn = Boolean(session)

  // Strava yetki sayfasından dönüş (?code=…&state=strava): oturum hazırken işle, Spor'a git.
  useEffect(() => {
    if (loggedIn && handleStravaReturn()) navigate('/spor', { replace: true })
  }, [loggedIn, navigate])

  useEffect(() => {
    if (!configured) return
    // onAuthStateChange ilk olarak INITIAL_SESSION yayınlar; ayrıca getSession gerekmez.
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!s) queryClient.clear() // çıkışta önbellekteki kişisel veriler kalmasın
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configured) {
    return <p className="center error">Supabase ayarları eksik: VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY tanımlanmalı.</p>
  }
  if (session === undefined) return <p className="center muted">Yükleniyor…</p>
  if (!session) return <Login />

  return (
    <div className="app">
      <header className="topbar">
        <strong>Günlük</strong>
        <NavLink to="/profil">Profil</NavLink>
      </header>
      <main>
        <ErrorBoundary>
        <Suspense fallback={<p className="muted center">Yükleniyor…</p>}>
          <Routes>
            <Route path="/" element={<Day />} />
            <Route path="/vucut" element={<Vucut />} />
            <Route path="/yemek" element={<FoodPage />} />
            <Route path="/yemek/besinler" element={<MyFoods />} />
            <Route path="/spor" element={<Spor />} />
            <Route path="/calisma" element={<Calisma />} />
            <Route path="/calisma/kalici" element={<Kalici />} />
            <Route path="/calisma/odak" element={<Odak />} />
            <Route path="/calisma/kitap/:id" element={<BookDetail />} />
            <Route path="/profil" element={<Profil />} />
            <Route path="/kilo" element={<Navigate to="/vucut" replace />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
      <nav className="bottomnav">
        <NavLink to="/" end>Gün</NavLink>
        <NavLink to="/vucut">Vücut</NavLink>
        <NavLink to="/yemek">Yemek</NavLink>
        <NavLink to="/spor">Spor</NavLink>
        <NavLink to="/calisma">Çalışma</NavLink>
      </nav>
    </div>
  )
}
