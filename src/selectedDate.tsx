import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { todayStr } from './date'
import { validDate } from './lib/validDate'

// Uygulama genelinde ortak seçili gün. sessionStorage oturumla sınırlıdır: uygulama yeniden açılınca bugüne döner.
const KEY = 'gunluk.tarih'

type Ctx = { date: string; today: string; setDate: (d: string) => void }
const SelectedDateContext = createContext<Ctx | null>(null)

// Başlangıç: önce URL'deki geçerli ?tarih= (bugüne kırpılmış), sonra sessionStorage, sonra bugün.
function initial(search: string, today: string): string {
  const q = validDate(new URLSearchParams(search).get('tarih'))
  if (q) return q > today ? today : q
  try {
    const v = validDate(sessionStorage.getItem(KEY))
    if (v && v <= today) return v
  } catch { /* depolama kapalı */ }
  return today
}

export function SelectedDateProvider({ children }: { children: ReactNode }) {
  const loc = useLocation()
  const navigate = useNavigate()
  const [today, setToday] = useState(todayStr)
  const todayRef = useRef(today)
  const [date, setDateState] = useState(() => initial(loc.search, todayStr()))

  const setDate = useCallback((d: string) => {
    const v = validDate(d)
    if (!v) return
    const t = todayStr()
    todayRef.current = t
    setToday(t)
    const next = v > t ? t : v // gelecek gün seçilemez
    setDateState(next)
    try { sessionStorage.setItem(KEY, next) } catch { /* depolama kapalı */ }
  }, [])

  // Gece yarısı geçince (ya da uygulama arka plandan dönünce) bugüne dön.
  useEffect(() => {
    const check = () => {
      if (todayStr() !== todayRef.current) setDate(todayStr())
    }
    const id = window.setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [setDate])

  // ?tarih=… ile gelinen sayfa seçili günü ayarlar; sonra yalnızca `tarih` URL'den silinir (eski tarih geri sarmasın).
  useEffect(() => {
    const q = new URLSearchParams(loc.search)
    const v = validDate(q.get('tarih'))
    if (q.has('tarih')) {
      if (v) setDate(v)
      q.delete('tarih')
      const s = q.toString()
      navigate({ pathname: loc.pathname, search: s ? '?' + s : '', hash: loc.hash }, { replace: true })
    }
  }, [loc.key, loc.search, loc.pathname, loc.hash, navigate, setDate])

  const value = useMemo(() => ({ date, today, setDate }), [date, today, setDate])
  return <SelectedDateContext.Provider value={value}>{children}</SelectedDateContext.Provider>
}

export function useSelectedDate(): Ctx {
  const c = useContext(SelectedDateContext)
  if (!c) throw new Error('SelectedDateProvider eksik')
  return c
}
