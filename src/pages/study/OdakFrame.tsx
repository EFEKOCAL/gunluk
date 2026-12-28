import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useFrameTheme } from '../../theme'
import { KENDINE_GEL_URL } from '../../study'
import { odakPenceresiniTanit, useBlokDurumu } from '../../data/blokDurumu'
import { altBosluk, useKalinanYer } from './iframeYeri'

const EKRANLAR = ['pano', 'odak', 'blok', 'acil', 'program', 'hazirlik', 'rehber', 'gecmis'] // Odak'ın hash rotaları (kendine-gel app.js); pano = ana ekranı, odak = süren blok

// ?ekran= Odak'ın bir ekranını doğrudan açar (Çalışma girişindeki araçlar).
// ?dk=..&ders=.. gelirse Kendine Gel'in blok formu bunlar seçili açılır; hatirla=1 görev alanını da doldurur.
// Sorgu yoksa '' döner: Odak kaldığı ekranda kalır.
function istenen(search: string): string {
  const q = new URLSearchParams(search)
  const ekran = q.get('ekran')
  if (ekran && EKRANLAR.includes(ekran)) return `#/${ekran === 'pano' ? '' : ekran}`
  if (q.get('dk') || q.get('ders')) return `#/blok/${encodeURIComponent(q.get('dk') ?? '')}/${encodeURIComponent(q.get('ders') ?? '')}${q.get('hatirla') ? '/hatirla' : ''}`
  return ''
}

// Blok, mola ya da alarm sürerken iframe başka sayfada da (gizli) yaşar: sayaç işler, bitiş sesi ders okurken de çalar.
// Süren bir şey yoksa yalnızca /calisma/odak'ta açılır.
export default function OdakFrame() {
  const { pathname } = useLocation()
  const acik = pathname === '/calisma/odak'
  const canli = useBlokDurumu() != null
  return acik || canli ? <Cerceve acik={acik} /> : null
}

function Cerceve({ acik }: { acik: boolean }) {
  const { search, key } = useLocation()
  const ref = useRef<HTMLIFrameElement>(null)
  const onLoad = useFrameTheme(ref)
  const [ilk] = useState(() => (acik ? istenen(search) : '#/odak'))
  const src = useKalinanYer(ref, KENDINE_GEL_URL + ilk, 'Odak', ilk !== '')
  const [box, setBox] = useState({ top: 0, bottom: 0 })

  // Yaşayan iframe'de ekran değiştirmek: yeniden yüklenmez, tarayıcı geçmişine adım eklenmez.
  const gidilen = useRef(acik ? key : null)
  useEffect(() => {
    if (!acik) { gidilen.current = null; return }
    if (gidilen.current === key) return
    gidilen.current = key
    const hash = istenen(search)
    if (hash) ref.current?.contentWindow?.location.replace(KENDINE_GEL_URL + hash)
  }, [acik, key, search])

  useEffect(() => {
    odakPenceresiniTanit(() => ref.current?.contentWindow)
    return () => odakPenceresiniTanit(() => null)
  }, [])

  useLayoutEffect(() => {
    if (!acik) return
    function measure() {
      const t = document.querySelector<HTMLElement>('.topbar')
      setBox({ top: t ? t.offsetTop + t.offsetHeight : 0, bottom: altBosluk() })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [acik])

  return (
    <div className="kalici" style={{ top: box.top, bottom: box.bottom, visibility: acik ? 'visible' : 'hidden' }}>
      <iframe ref={ref} src={src} title="Odak" onLoad={onLoad} />
    </div>
  )
}
