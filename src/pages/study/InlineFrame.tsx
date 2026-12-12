import { useLayoutEffect, useRef, useState } from 'react'

// Sayfa içindeki yerinden alt gezinmeye kadar kalan alanı dolduran iframe (Çalışma › Dersler'de Kendine Gel).
export default function InlineFrame({ url, title }: { url: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(500)

  useLayoutEffect(() => {
    function measure() {
      const el = ref.current
      if (!el) return
      const nav = document.querySelector<HTMLElement>('.bottomnav')
      const top = el.getBoundingClientRect().top + window.scrollY
      setHeight(Math.max(320, window.innerHeight - top - (nav ? nav.offsetHeight : 0)))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  return <iframe ref={ref} src={url} title={title} style={{ width: '100%', height, border: 0, display: 'block', background: 'var(--bg)' }} />
}
