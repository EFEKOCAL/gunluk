import { useSyncExternalStore } from 'react'

// Süren odak bloğu ve mola, Günlük'ün her sayfasında görünsün diye Odak'ın (public/kendine-gel) kaydından okunur; yazılmaz.
// Bitiş alarmı Odak'ın kendi sayfasında çalar: arkadaki iframe'in (OdakFrame) alarm şeridine bakılır.
export type BlokDurumu =
  | { tur: 'blok'; ders: string | null; metin: string } // metin: '18 dk' | 'Duraklatıldı'
  | { tur: 'mola' | 'alarm'; metin: string }
  | null

let odakPenceresi: () => Window | null | undefined = () => null
export const odakPenceresiniTanit = (f: typeof odakPenceresi) => { odakPenceresi = f }

type Kayit = {
  active?: { id: string; start: number; end: number | null; paused?: number; pause?: { t: number } | null } | null
  break?: { end: number } | null
  entries?: { id: string; course?: string | null; courseOther?: string }[]
}

let ham: string | null = null
let kayit: Kayit | null = null
function oku(): Kayit | null {
  try {
    const v = localStorage.getItem('kendinegel.v1')
    if (v !== ham) { ham = v; kayit = v ? JSON.parse(v) : null } // her saniye bütün geçmiş çözümlenmesin
  } catch { kayit = null }
  return kayit
}

// Saniye gösterilmez: ders okurken göz sayaca kaymasın.
const dk = (ms: number, yuvarla: (n: number) => number) => {
  const n = Math.max(0, yuvarla(ms / 60e3))
  return n >= 60 ? `${Math.floor(n / 60)} sa ${n % 60} dk` : `${n} dk`
}

function hesapla(): BlokDurumu {
  try {
    const a = odakPenceresi()?.document.getElementById('alarm')
    if (a && !a.hidden) return { tur: 'alarm', metin: a.querySelector('span')?.textContent || 'Süre doldu' }
  } catch { /* iframe henüz yüklenmedi */ }
  const d = oku()
  const a = d?.active
  if (a) {
    const e = d?.entries?.find((x) => x.id === a.id)
    const metin = a.pause ? 'Duraklatıldı' : a.end == null ? dk(Date.now() - a.start - (a.paused ?? 0), Math.floor) : dk(a.end - Date.now(), Math.ceil)
    return { tur: 'blok', ders: e?.course ?? null, metin }
  }
  if (d?.break) return { tur: 'mola', metin: `Mola ${dk(d.break.end - Date.now(), Math.ceil)}` }
  return null
}

let durum: BlokDurumu = hesapla()
const dinleyenler = new Set<() => void>()
let zaman = 0
function yenile() {
  const y = hesapla()
  if (JSON.stringify(y) === JSON.stringify(durum)) return
  durum = y
  dinleyenler.forEach((f) => f())
}
function abone(f: () => void) {
  if (!dinleyenler.size) zaman = window.setInterval(yenile, 1000)
  dinleyenler.add(f)
  return () => {
    dinleyenler.delete(f)
    if (!dinleyenler.size) clearInterval(zaman)
  }
}
// Mini pencere: açıkken blok ekranının adresi (hash), kapalıyken null.
let mini: string | null = null
const miniDinleyen = new Set<() => void>()
export function miniAyarla(hash: string | null) {
  mini = hash
  miniDinleyen.forEach((f) => f())
}
export const useMini = () => useSyncExternalStore((f) => { miniDinleyen.add(f); return () => { miniDinleyen.delete(f) } }, () => mini)

export const useBlokDurumu = () => useSyncExternalStore(abone, () => durum)

// Odak'ın kendi "sesi kapat" kanalı (kendine-gel app.js, alarmChan).
export function alarmiSustur() {
  try {
    const c = new BroadcastChannel('kendinegel-alarm')
    c.postMessage('stop')
    c.close()
  } catch { /* eski tarayıcı: Odak ekranındaki dokunuş susturur */ }
}
