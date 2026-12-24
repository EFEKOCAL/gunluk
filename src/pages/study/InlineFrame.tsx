import { useLayoutEffect, useRef, useState } from 'react'
import { useFrameTheme } from '../../theme'

// Sayfa içindeki yerinden alt gezinmeye kadar kalan alanı dolduran iframe (Çalışma › Çalışma geçmişi'nde Kendine Gel).
// full: iframe ekrana sabitlenir ve tam genişlik alır; sayfa ayrıca kaymaz (Ders kaynakları: uzun metin ve geniş haritalar).
export default function InlineFrame({ url, title, full = false }: { url: string; title: string; full?: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [{ top, height }, setPos] = useState({ top: 0, height: 500 })
  const onLoad = useFrameTheme(ref)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    function measure() {
      const nav = document.querySelector<HTMLElement>('.bottomnav')
      const top = el!.getBoundingClientRect().top + window.scrollY
      const height = Math.max(320, window.innerHeight - top - (nav ? nav.offsetHeight : 0))
      setPos((p) => (p.top === top && p.height === height ? p : { top, height }))
    }
    measure()
    window.addEventListener('resize', measure)
    // Üstteki çevrimdışı çubuğu açılıp kapanınca yer yeniden ölçülür.
    const ro = new ResizeObserver(measure)
    if (el.parentElement) ro.observe(el.parentElement)
    return () => { window.removeEventListener('resize', measure); ro.disconnect() }
  }, [])

  return (
    <div ref={box}>
      <iframe ref={ref} src={url} title={title} onLoad={onLoad}
        style={{ width: '100%', height, border: 0, display: 'block', background: 'var(--bg)', ...(full ? { position: 'fixed', left: 0, top } : {}) }} />
    </div>
  )
}
