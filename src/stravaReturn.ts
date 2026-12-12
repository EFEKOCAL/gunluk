// Strava yetki sayfasından dönüş: ?code=…&state=strava → kodu edge function'a verir, sonucu Spor sayfasına bildirir.
import { useSyncExternalStore } from 'react'
import { STATE_KEY, callStrava, redirectUri } from './strava'

export type ReturnState = { status: 'working' | 'done' | 'error'; text: string } | null

let state: ReturnState = null
const listeners = new Set<() => void>()
const set = (s: ReturnState) => {
  state = s
  listeners.forEach((l) => l())
}

export function useStravaReturn(): ReturnState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export const clearStravaReturn = () => set(null)

// Dönüş adresindeyse işlemi başlatır ve true döner (çağıran #/spor'a gider).
export function handleStravaReturn(): boolean {
  const q = new URLSearchParams(window.location.search)
  if (!q.has('state') || !(q.has('code') || q.has('error'))) return false
  const code = q.get('code')
  const scope = q.get('scope') ?? ''
  const expected = sessionStorage.getItem(STATE_KEY)
  const ok = expected !== null && q.get('state') === expected
  sessionStorage.removeItem(STATE_KEY)
  // Kod tek kullanımlık: adresi hemen temizle (StrictMode'da ikinci çalışma boş kalır).
  window.history.replaceState(null, '', window.location.pathname + window.location.hash)

  if (!ok) {
    set({ status: 'error', text: 'Güvenlik doğrulaması başarısız, yeniden bağlan.' })
    return true
  }
  if (q.get('error') || !code) {
    set({ status: 'error', text: q.get('error') === 'access_denied' ? 'Strava izni verilmedi.' : 'Strava bağlantısı kurulamadı.' })
    return true
  }
  set({ status: 'working', text: 'Strava bağlanıyor, geçmiş aktiviteler aktarılıyor…' })
  callStrava<{ imported: number }>({ action: 'exchange', code, scope, redirect_uri: redirectUri() })
    .then((r) => set({ status: 'done', text: `${r.imported.toLocaleString('tr-TR')} aktivite içe aktarıldı.` }))
    .catch((e) => set({ status: 'error', text: 'Strava bağlanamadı: ' + (e instanceof Error ? e.message : String(e)) }))
  return true
}
