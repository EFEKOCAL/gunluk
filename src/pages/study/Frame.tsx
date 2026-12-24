import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useFrameTheme } from '../../theme'
import { useKalinanYer } from './InlineFrame'

// Günlük içinde kopyası duran bir uygulamayı (Kendine Gel), üst çubuk ile alt gezinme arasındaki alanı dolduran iframe'de açar.
export default function Frame({ url, title }: { url: string; title: string }) {
  const [box, setBox] = useState({ top: 0, bottom: 0 })
  const ref = useRef<HTMLIFrameElement>(null)
  const onLoad = useFrameTheme(ref)
  const src = useKalinanYer(ref, url, title, url.includes('#'))   // # yalnızca ?dk= sorgusuyla gelir

  useLayoutEffect(() => {
    function measure() {
      const t = document.querySelector<HTMLElement>('.topbar')
      const n = document.querySelector<HTMLElement>('.bottomnav')
      setBox({ top: t ? t.offsetTop + t.offsetHeight : 0, bottom: n ? n.offsetHeight : 0 })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  return (
    <div className="kalici" style={{ top: box.top, bottom: box.bottom }}>
      <div className="kalici-bar">
        <Link to="/calisma">← Çalışma</Link>
        <a href={url} target="_blank" rel="noopener noreferrer">Yeni sekmede aç</a>
      </div>
      <iframe ref={ref} src={src} title={title} onLoad={onLoad} />
    </div>
  )
}
