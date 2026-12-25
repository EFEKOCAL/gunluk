import { useLayoutEffect, useRef, useState } from 'react'
import { useFrameTheme } from '../../theme'
import { altBosluk, useKalinanYer } from './iframeYeri'

// Günlük içinde kopyası duran bir uygulamayı (Kendine Gel), üst çubuk ile alt gezinme arasındaki alanı dolduran iframe'de açar.
export default function Frame({ url, title }: { url: string; title: string }) {
  const [box, setBox] = useState({ top: 0, bottom: 0 })
  const ref = useRef<HTMLIFrameElement>(null)
  const onLoad = useFrameTheme(ref)
  const src = useKalinanYer(ref, url, title, url.includes('#'))   // # yalnızca ?dk= ya da ?ekran= sorgusuyla gelir

  useLayoutEffect(() => {
    function measure() {
      const t = document.querySelector<HTMLElement>('.topbar')
      setBox({ top: t ? t.offsetTop + t.offsetHeight : 0, bottom: altBosluk() })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  return (
    <div className="kalici" style={{ top: box.top, bottom: box.bottom }}>
      <iframe ref={ref} src={src} title={title} onLoad={onLoad} />
    </div>
  )
}
