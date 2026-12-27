import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { flushSync } from 'react-dom'

const BEKLE = 350 // ms: bu kadar basılı tutulunca kart kalkar
const OYNAMA = 8 // px: kart kalkmadan bu kadar oynarsa kaydırma ya da normal dokunma sayılır
const YERLES = 160 // ms: bırakılan kartın yerine oturması

// Öğün kartlarını basılı tutup sürükleyerek sıralar. Kartlar aynı ebeveynde [data-ogun] taşır.
// Sürüklerken yalnızca stil değişir; sıra bırakınca birak(eski yer, yeni yer) ile bildirilir.
export function useOgunSirala(acik: boolean, anahtar: string, birak: (from: number, to: number) => void) {
  const birakRef = useRef(birak)
  birakRef.current = birak
  const durdur = useRef<(() => void) | null>(null)

  // Liste değişirse, panel açılırsa ya da sayfadan çıkılırsa sürükleme yarıda bırakılır.
  useEffect(() => () => durdur.current?.(), [acik, anahtar])

  return useCallback((e: ReactPointerEvent<HTMLElement>) => {
    if (!acik || durdur.current || e.button !== 0 || !e.isPrimary) return
    if ((e.target as Element).closest('input, textarea, select, form')) return
    const kart = e.currentTarget
    const pid = e.pointerId
    const x0 = e.clientX
    const y0 = e.clientY
    let y = y0
    let kalkti = false
    let bitti = false
    let kare = 0
    let zaman = 0
    let kartlar: HTMLElement[] = []
    let ust: number[] = [] // sayfa koordinatı: sürüklerken sayfa kaysa da geçerli
    let alt: number[] = []
    let i = 0
    let hedef = 0
    let kaydir0 = 0

    const temizle = () => {
      clearTimeout(zaman)
      cancelAnimationFrame(kare)
      window.removeEventListener('pointermove', oynat)
      window.removeEventListener('pointerup', kaldir)
      window.removeEventListener('pointercancel', vazgec)
      window.removeEventListener('blur', vazgec)
      window.removeEventListener('keydown', tus)
      window.removeEventListener('touchmove', kaydirma)
      window.removeEventListener('contextmenu', menu)
      for (const k of kartlar) { k.style.transform = ''; k.style.transition = '' }
      kart.classList.remove('surukleniyor')
      document.documentElement.classList.remove('ogun-suruk')
      durdur.current = null
    }

    const kaldirKart = () => {
      kalkti = true
      kartlar = [...kart.parentElement!.querySelectorAll<HTMLElement>(':scope > [data-ogun]')]
      i = hedef = kartlar.indexOf(kart)
      kaydir0 = window.scrollY
      const kutular = kartlar.map((k) => k.getBoundingClientRect())
      ust = kutular.map((r) => r.top + kaydir0)
      alt = kutular.map((r) => r.bottom + kaydir0)
      for (const k of kartlar) if (k !== kart) k.style.transition = 'transform .18s ease'
      kart.classList.add('surukleniyor')
      document.documentElement.classList.add('ogun-suruk')
      navigator.vibrate?.(15)
      kare = requestAnimationFrame(ciz)
    }

    const ciz = () => {
      const son = kartlar.length - 1
      // Ekranın kenarına gelince sayfa kayar (altta telefon menüsü durduğu için pay daha geniş).
      const tasma = y < 90 ? y - 90 : y > window.innerHeight - 130 ? y - (window.innerHeight - 130) : 0
      if (tasma && ((tasma < 0 && hedef > 0) || (tasma > 0 && hedef < son))) window.scrollBy(0, Math.max(-14, Math.min(14, tasma / 6)))
      const fark = Math.max(ust[0] - ust[i], Math.min(alt[son] - alt[i], y - y0 + window.scrollY - kaydir0))
      kart.style.transform = `translateY(${fark}px)`
      hedef = i
      kartlar.forEach((_, j) => {
        const orta = (ust[j] + alt[j]) / 2
        if (j < i && ust[i] + fark < orta) hedef = Math.min(hedef, j)
        if (j > i && alt[i] + fark > orta) hedef = j
      })
      const adim = alt[i] - ust[i] + (ust[1] - alt[0])
      kartlar.forEach((k, j) => {
        if (j === i) return
        const kay = j > i && j <= hedef ? -adim : j < i && j >= hedef ? adim : 0
        k.style.transform = kay ? `translateY(${kay}px)` : ''
      })
      kare = requestAnimationFrame(ciz)
    }

    const yerles = (yer: number) => {
      bitti = true
      cancelAnimationFrame(kare)
      hedef = yer
      // Bırakınca gelen tıklama kartın içindeki düğmeyi çalıştırmasın.
      const yut = (c: Event) => { c.preventDefault(); c.stopPropagation() }
      window.addEventListener('click', yut, true)
      setTimeout(() => window.removeEventListener('click', yut, true), YERLES)
      if (yer === i) for (const k of kartlar) if (k !== kart) k.style.transform = ''
      kart.style.transition = `transform ${YERLES}ms ease`
      kart.style.transform = `translateY(${yer > i ? alt[yer] - alt[i] : ust[yer] - ust[i]}px)`
      zaman = window.setTimeout(() => {
        if (yer !== i) flushSync(() => birakRef.current(i, yer))
        temizle()
      }, YERLES)
    }

    const oynat = (m: PointerEvent) => {
      if (m.pointerId !== pid || bitti) return
      y = m.clientY
      if (!kalkti && Math.hypot(m.clientX - x0, y - y0) > OYNAMA) temizle()
    }
    const kaldir = (m: PointerEvent) => {
      if (m.pointerId !== pid || bitti) return
      if (kalkti) yerles(hedef)
      else temizle()
    }
    const vazgec = () => { if (bitti) return; if (kalkti) yerles(i); else temizle() }
    const tus = (k: KeyboardEvent) => { if (k.key === 'Escape') vazgec() }
    const kaydirma = (t: TouchEvent) => { if (kalkti && t.cancelable) t.preventDefault() }
    const menu = (m: Event) => { if (kalkti || e.pointerType !== 'mouse') m.preventDefault() }

    window.addEventListener('pointermove', oynat)
    window.addEventListener('pointerup', kaldir)
    window.addEventListener('pointercancel', vazgec)
    window.addEventListener('blur', vazgec)
    window.addEventListener('keydown', tus)
    window.addEventListener('touchmove', kaydirma, { passive: false })
    window.addEventListener('contextmenu', menu)
    durdur.current = temizle
    zaman = window.setTimeout(kaldirKart, BEKLE)
  }, [acik])
}
