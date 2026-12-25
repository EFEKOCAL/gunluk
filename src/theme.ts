import { useEffect, type RefObject } from 'react'

export type Tema = 'koyu' | 'acik' | 'sistem'
const KEY = 'gunluk.tema'
const COLORS = { dark: '#181614', light: '#ecebe8' }
const listeners = new Set<() => void>()

export function getTema(): Tema {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'koyu' || v === 'acik' || v === 'sistem') return v
  } catch { /* depolama kapalı */ }
  return 'koyu'
}

export function resolved(t: Tema = getTema()): 'dark' | 'light' {
  if (t === 'sistem') return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  return t === 'acik' ? 'light' : 'dark'
}

export function applyTheme() {
  const r = resolved()
  document.documentElement.dataset.theme = r
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLORS[r])
  listeners.forEach((f) => f())
}

export function setTema(t: Tema) {
  try { localStorage.setItem(KEY, t) } catch { /* depolama kapalı */ }
  applyTheme()
}

export function initTheme() {
  applyTheme()
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (getTema() === 'sistem') applyTheme()
  })
}

// Aynı origin'deki gömülü uygulamanın (iframe) belgesine temayı yazar.
export function syncFrame(el: HTMLIFrameElement | null) {
  try {
    const d = el?.contentDocument
    if (!d) return
    d.documentElement.dataset.theme = resolved()
    d.documentElement.dataset.gomulu = '' // gömülü kopya kendi başlık çubuğunu sadeleştirir (gunluk-theme.css)
  } catch { /* farklı origin */ }
}

// iframe yüklenince ve tema değişince temayı iframe'e uygular; döndürülen onLoad iframe'e verilir.
export function useFrameTheme(ref: RefObject<HTMLIFrameElement | null>) {
  useEffect(() => {
    const f = () => syncFrame(ref.current)
    listeners.add(f)
    return () => { listeners.delete(f) }
  }, [ref])
  return () => syncFrame(ref.current)
}
