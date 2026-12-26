// Geniş ekran: sayfalar bu genişlikten sonra çok sütunlu düzene geçer (styles.css'teki 1200px ile aynı olmalı).
import { useSyncExternalStore } from 'react'

const sorgu = matchMedia('(min-width: 1200px)')

export const genisMi = () => sorgu.matches
export function useGenis(): boolean {
  return useSyncExternalStore((l) => { sorgu.addEventListener('change', l); return () => sorgu.removeEventListener('change', l) }, genisMi)
}
