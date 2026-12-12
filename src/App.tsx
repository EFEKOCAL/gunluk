import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { configured, supabase } from './supabase'
import Login from './pages/Login'
import Day from './pages/Day'
import Vucut from './pages/Vucut'
import Profil from './pages/Profil'
import FoodPage from './pages/food/FoodPage'
import MyFoods from './pages/food/MyFoods'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    if (!configured) return
    // onAuthStateChange ilk olarak INITIAL_SESSION yayınlar; ayrıca getSession gerekmez.
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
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
        <Routes>
          <Route path="/" element={<Day />} />
          <Route path="/vucut" element={<Vucut />} />
          <Route path="/yemek" element={<FoodPage />} />
          <Route path="/yemek/besinler" element={<MyFoods />} />
          <Route path="/profil" element={<Profil />} />
          <Route path="/kilo" element={<Navigate to="/vucut" replace />} />
        </Routes>
      </main>
      <nav className="bottomnav">
        <NavLink to="/" end>Gün</NavLink>
        <NavLink to="/vucut">Vücut</NavLink>
        <NavLink to="/yemek">Yemek</NavLink>
      </nav>
    </div>
  )
}
