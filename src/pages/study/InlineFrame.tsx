import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useFrameTheme } from '../../theme'

// Sayfa içindeki yerinden alt gezinmeye kadar kalan alanı ölçer (InlineFrame ve KaynakFrame ortak kullanır).
export function useYer() {
  const box = useRef<HTMLDivElement>(null)
  const [yer, setYer] = useState<{ top: number; height: number } | null>(null)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    function measure() {
      const nav = document.querySelector<HTMLElement>('.bottomnav')
      const top = Math.ceil(el!.getBoundingClientRect().top + window.scrollY) // kesirli yerde iframe'in üst kenarı bulanık çizilir
      const height = Math.max(320, window.innerHeight - top - (nav ? nav.offsetHeight : 0))
      setYer((p) => (p && p.top === top && p.height === height ? p : { top, height }))
    }
    measure()
    window.addEventListener('resize', measure)
    // Üstteki çevrimdışı çubuğu açılıp kapanınca yer yeniden ölçülür.
    const ro = new ResizeObserver(measure)
    if (el.parentElement) ro.observe(el.parentElement)
    return () => { window.removeEventListener('resize', measure); ro.disconnect() }
  }, [])

  return { box, yer }
}

// Sökülen iframe'in kaldığı ekran (location.hash), title başına uygulama açık kaldıkça hatırlanır.
const kalinan = new Map<string, string>()

// Döndürülen adres iframe'e verilir; hatırlanan değer sonradan değişse de iframe yeniden yüklenmez.
// sorgulu: adres sayfa sorgusundan geldi, hatırlanan yerine o açılır.
export function useKalinanYer(ref: RefObject<HTMLIFrameElement | null>, url: string, title: string, sorgulu = false) {
  const [s, setS] = useState(() => {
    const hash = kalinan.get(title)
    return { url, src: sorgulu || hash === undefined ? url : url.split('#')[0] + hash }
  })
  if (s.url !== url) setS({ url, src: url })

  // Layout effect: temizlik iframe belgeden çıkmadan önce çalışır.
  useLayoutEffect(() => {
    const el = ref.current
    return () => {
      try {
        const l = el?.contentWindow?.location
        if (l && l.protocol !== 'about:') kalinan.set(title, l.hash)
      } catch { /* farklı origin */ }
    }
  }, [ref, title])

  return s.src
}

// Sayfa içindeki yerinden alt gezinmeye kadar kalan alanı dolduran iframe (Çalışma › Çalışma geçmişi'nde Kendine Gel).
export default function InlineFrame({ url, title }: { url: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const { box, yer } = useYer()
  const src = useKalinanYer(ref, url, title)
  const onLoad = useFrameTheme(ref)

  return (
    <div ref={box}>
      <iframe ref={ref} src={src} title={title} onLoad={onLoad}
        style={{ width: '100%', height: yer?.height ?? 500, border: 0, display: 'block', background: 'var(--bg)' }} />
    </div>
  )
}
