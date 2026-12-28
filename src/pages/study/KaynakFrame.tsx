import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useFrameTheme } from '../../theme'
import { KALICI_URL } from '../../study'
import { useGuest } from '../../data/local'
import { dersId } from '../../dersler'
import { useYer } from './iframeYeri'

// Ders kaynakları iframe'i bir kez açılınca uygulama açık kaldıkça yaşar: başka sayfadayken yalnızca gizlenir,
// açık ders/sayfa ve kaydırma korunur. Dersler sayfası yalnızca yerini bildirir.
type Yer = { top: number; height: number } | null
let yer: Yer = null // null: ekranda değil
const dinleyenler = new Set<() => void>()
function yaz(y: Yer) {
  yer = y
  dinleyenler.forEach((f) => f())
}
function abone(f: () => void) {
  dinleyenler.add(f)
  return () => { dinleyenler.delete(f) }
}

let pencere: () => Window | null | undefined = () => null
let hedef: string | null = null // iframe ilk kez açılırken gidilecek ders

// Açık olan ders; iframe kapalıysa son kalınan yerden (kalici gorunum.js 'kaynak.yer').
export function acikDers(): string | null {
  let hash = ''
  try { hash = pencere()?.location.hash || JSON.parse(localStorage.getItem('kaynak.yer') ?? 'null')?.hash || '' } catch { /* bozuk kayıt */ }
  return hash.split('/')[1] || null
}

// Zaten o dersteyse kaldığı sayfa bozulmaz.
function dersiAc(id: string) {
  if (acikDers() === id) return
  const w = pencere()
  if (w) w.location.replace(`${KALICI_URL}#/${id}`)
  else hedef = id
}

// /dersler. ?ders=Odak'taki ders adı: süren bloğun dersini açar.
// Misafirde yoktur: ders kaynakları site sahibinin derslerine göre elle hazırlanıyor.
export default function Dersler() {
  const guest = useGuest()
  const { search, key } = useLocation()
  const { box, yer: olcu } = useYer()
  useLayoutEffect(() => {
    const id = dersId(new URLSearchParams(search).get('ders'))
    if (id && !guest) dersiAc(id)
  }, [search, key, guest])
  useLayoutEffect(() => { if (olcu) yaz(olcu) }, [olcu])
  useEffect(() => () => yaz(null), [])
  if (guest) return <Navigate to="/calisma" replace />
  return <div ref={box} />
}

export function KaynakFrame() {
  const simdi = useSyncExternalStore(abone, () => yer)
  const [son, setSon] = useState(simdi) // gizliyken son ölçüler korunur
  if (simdi && simdi !== son) setSon(simdi)
  return son && <Cerceve yer={son} acik={simdi != null} />
}

function Cerceve({ yer, acik }: { yer: { top: number; height: number }; acik: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const onLoad = useFrameTheme(ref)
  const [src] = useState(() => (hedef ? `${KALICI_URL}#/${hedef}` : KALICI_URL))
  useEffect(() => {
    hedef = null
    pencere = () => ref.current?.contentWindow
    return () => { pencere = () => null }
  }, [])

  return (
    <iframe ref={ref} src={src} title="Ders kaynakları" onLoad={onLoad} allowFullScreen
      style={{ position: 'fixed', left: 0, top: yer.top, width: '100%', height: yer.height, border: 0, background: 'var(--bg)', visibility: acik ? 'visible' : 'hidden' }} />
  )
}
