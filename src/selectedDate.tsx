import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { todayStr } from './date'
import { validDate } from './lib/validDate'

// Uygulama genelinde ortak seçili gün. sessionStorage oturumla sınırlıdır: uygulama yeniden açılınca bugüne döner.
const KEY = 'gunluk.tarih'

type Ctx = { date: string; today: string; setDate: (d: string) => void }
const SelectedDateContext = createContext<Ctx | null>(null)

function readStored(today: string): string {
  try {
    const v = validDate(sessionStorage.getItem(KEY))
    if (v && v <= today) return v
  } catch { /* depolama kapalı */ }
  return today
}

export function SelectedDateProvider({ children }: { children: ReactNode }) {
  const [today, setToday] = useState(todayStr)
  const [date, setDateState] = useState(() => readStored(todayStr()))
  const loc = useLocation()

  const setDate = useCallback((d: string) => {
    const v = validDate(d)
    if (!v) return
    const t = todayStr()
    const next = v > t ? t : v // gelecek gün seçilemez
    setDateState(next)
    try { sessionStorage.setItem(KEY, next) } catch { /* depolama kapalı */ }
  }, [])

  // Gece yarısı geçince (ya da uygulama arka plandan dönünce) bugüne dön.
  useEffect(() => {
    let seen = todayStr()
    const check = () => {
      const t = todayStr()
      if (t === seen) return
      seen = t
      setToday(t)
      setDate(t)
    }
    const id = window.setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [setDate])

  // ?tarih=… ile gelinen sayfa seçili günü ayarlar (her gezinmede).
  useEffect(() => {
    const v = validDate(new URLSearchParams(loc.search).get('tarih'))
    if (v) setDate(v)
  }, [loc.key, loc.search, setDate])

  const value = useMemo(() => ({ date, today, setDate }), [date, today, setDate])
  return <SelectedDateContext.Provider value={value}>{children}</SelectedDateContext.Provider>
}

export function useSelectedDate(): Ctx {
  const c = useContext(SelectedDateContext)
  if (!c) throw new Error('SelectedDateProvider eksik')
  return c
}
