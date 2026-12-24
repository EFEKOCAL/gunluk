import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useFrameTheme } from '../../theme'
import { KALICI_URL } from '../../study'
import { useYer } from './InlineFrame'

// Ders kaynakları iframe'i bir kez açılınca uygulama açık kaldıkça yaşar: başka sayfadayken yalnızca gizlenir,
// açık ders/sayfa ve kaydırma korunur. Çalışma sayfası yalnızca yerini (KaynakYeri) bildirir.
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

// Calisma'da iframe'in duracağı yer (yüksekliksiz).
export function KaynakYeri() {
  const { box, yer: olcu } = useYer()
  useLayoutEffect(() => { if (olcu) yaz(olcu) }, [olcu])
  useEffect(() => () => yaz(null), [])
  return <div ref={box} />
}

export default function KaynakFrame() {
  const simdi = useSyncExternalStore(abone, () => yer)
  const [son, setSon] = useState(simdi) // gizliyken son ölçüler korunur
  if (simdi && simdi !== son) setSon(simdi)
  const ref = useRef<HTMLIFrameElement>(null)
  const onLoad = useFrameTheme(ref)
  if (!son) return null

  return (
    <iframe ref={ref} src={KALICI_URL} title="Ders kaynakları" onLoad={onLoad} allowFullScreen
      style={{ position: 'fixed', left: 0, top: son.top, width: '100%', height: son.height, border: 0, background: 'var(--bg)', visibility: simdi ? 'visible' : 'hidden' }} />
  )
}
