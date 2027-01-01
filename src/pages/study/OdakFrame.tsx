import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useFrameTheme } from '../../theme'
import { KENDINE_GEL_URL } from '../../study'
import { miniAyarla, odakPenceresiniTanit, useBlokDurumu, useMini } from '../../data/blokDurumu'
import Ikon from '../../components/Ikon'
import { altBosluk, useKalinanYer } from './iframeYeri'
import { useGenis } from '../../genis'
import BlokGecmisi from './BlokGecmisi'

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
// Süren bir şey yoksa yalnızca /calisma/odak'ta ve mini pencerede açılır. Mini pencere aynı iframe'in küçük hâlidir:
// üst çubuktaki düğme (BlokCipi) açar; blok başlayınca, dışına dokununca ya da sayfa değişince kapanır.
export default function OdakFrame() {
  const { pathname } = useLocation()
  const acik = pathname === '/calisma/odak'
  const canli = useBlokDurumu() != null
  const mini = useMini()
  return acik || canli || mini != null ? <Cerceve acik={acik} mini={acik ? null : mini} /> : null
}

function Cerceve({ acik, mini }: { acik: boolean; mini: string | null }) {
  const { pathname, search, key: anahtar } = useLocation()
  const key = anahtar + pathname + search // elle değişen adreste anahtar hep aynıdır
  const tur = useBlokDurumu()?.tur
  const blokta = tur === 'blok'
  const genis = useGenis()
  const [sekme, setSekme] = useState<'blok' | 'gecmis'>('blok')
  const [blokEkrani, setBlokEkrani] = useState(false) // iframe blok formunda ya da süren blokta: geçmiş yalnızca bunların yanında durur
  const kutu = useRef<HTMLDivElement>(null)
  const [boy, setBoy] = useState(320) // mini pencerede içeriğin yüksekliği
  const ref = useRef<HTMLIFrameElement>(null)
  const temaYaz = useFrameTheme(ref)
  const [yuklendi, setYuklendi] = useState(0)
  const onLoad = () => { temaYaz(); setYuklendi((n) => n + 1) }
  const [ilk] = useState(() => (acik ? istenen(search) : mini ?? '#/odak'))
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

  // Mini açılınca istenen ekrana gider (ilk yüklemede adres zaten odur).
  const oncekiMini = useRef(mini)
  useEffect(() => {
    if (mini != null && mini !== oncekiMini.current) ref.current?.contentWindow?.location.replace(KENDINE_GEL_URL + mini)
    oncekiMini.current = mini
  }, [mini])

  // Blok başlayınca kapanır: ders okurken saniye sayan saat açık kalmasın.
  const oncekiBlok = useRef(blokta)
  useEffect(() => {
    if (blokta && !oncekiBlok.current) miniAyarla(null)
    oncekiBlok.current = blokta
  }, [blokta])

  const oncekiSayfa = useRef(key)
  useEffect(() => {
    if (oncekiSayfa.current !== key) miniAyarla(null)
    oncekiSayfa.current = key
  }, [key])

  const miniAcik = mini != null
  // Pencere ya da sayfa değişince ve süre dolunca yine blok görünür.
  useEffect(() => setSekme('blok'), [key, miniAcik])
  useEffect(() => { if (tur === 'alarm') setSekme('blok') }, [tur])

  useEffect(() => {
    const w = ref.current?.contentWindow
    if (!w) return
    const bak = () => setBlokEkrani(/^#\/(blok|odak)/.test(w.location.hash))
    bak()
    w.addEventListener('hashchange', bak)
    return () => w.removeEventListener('hashchange', bak)
  }, [yuklendi])

  const yanda = acik && genis && blokEkrani // geniş ekranda ikisi yan yana
  const sekmeli = miniAcik || (acik && !genis && blokEkrani)
  const gecmiste = sekmeli && sekme === 'gecmis'
  const sekmeler = (
    <div className="sekmeler kucuk" role="group" aria-label="Blok ve geçmiş">
      <button type="button" aria-pressed={!gecmiste} onClick={() => setSekme('blok')}>Blok</button>
      <button type="button" aria-pressed={gecmiste} onClick={() => setSekme('gecmis')}>Geçmiş</button>
    </div>
  )

  useLayoutEffect(() => {
    const w = ref.current?.contentWindow
    const d = ref.current?.contentDocument
    if (!w || !d) return
    d.documentElement.toggleAttribute('data-mini', miniAcik)
    if (!miniAcik) return
    const olc = () => setBoy(Math.ceil(d.body.offsetHeight))
    olc()
    const ro = new ResizeObserver(olc)
    ro.observe(d.body)
    // İptal edilen blok Odak'ın ana ekranına döner; pencerede onun yeri yok.
    const git = () => { if (!/^#\/(blok|odak)/.test(w.location.hash)) miniAyarla(null) }
    w.addEventListener('hashchange', git)
    return () => { ro.disconnect(); w.removeEventListener('hashchange', git) }
  }, [miniAcik, yuklendi])

  // Dışına dokununca ya da Esc ile kapanır; ders kaynağı ayrı belge olduğu için orası da dinlenir.
  useEffect(() => {
    if (!miniAcik) return
    const dokun = (e: Event) => {
      const t = e.target as Element
      if (!kutu.current?.contains(t) && !t.closest?.('.blok-cipi')) miniAyarla(null)
    }
    const tus = (e: KeyboardEvent) => { if (e.key === 'Escape') miniAyarla(null) }
    const ders = document.querySelector<HTMLIFrameElement>('iframe[title="Ders kaynakları"]')?.contentDocument
    const odak = ref.current?.contentDocument
    const dersDokun = () => miniAyarla(null)
    document.addEventListener('pointerdown', dokun)
    ders?.addEventListener('pointerdown', dersDokun)
    const belgeler = [document, ders, odak]
    belgeler.forEach((b) => b?.addEventListener('keydown', tus))
    return () => {
      document.removeEventListener('pointerdown', dokun)
      ders?.removeEventListener('pointerdown', dersDokun)
      belgeler.forEach((b) => b?.removeEventListener('keydown', tus))
    }
  }, [miniAcik, yuklendi])

  useEffect(() => {
    odakPenceresiniTanit(() => ref.current?.contentWindow)
    return () => odakPenceresiniTanit(() => null)
  }, [])

  useLayoutEffect(() => {
    if (!acik && !miniAcik) return
    function measure() {
      const t = document.querySelector<HTMLElement>('.topbar')
      setBox({ top: t ? t.offsetTop + t.offsetHeight : 0, bottom: altBosluk() })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [acik, miniAcik])

  return (
    <div ref={kutu} className={['kalici', miniAcik && 'blok-mini', yanda && 'blok-yanda', gecmiste && 'gecmiste'].filter(Boolean).join(' ')} role={miniAcik ? 'dialog' : undefined} aria-label={miniAcik ? 'Blok' : undefined}
      style={miniAcik ? { top: box.top, height: gecmiste ? 560 : boy + 46, maxHeight: `calc(100dvh - ${box.top + box.bottom + 8}px)` } : { top: box.top, bottom: box.bottom, visibility: acik ? 'visible' : 'hidden' }}>
      {miniAcik && (
        <div className="blok-mini-bas">
          {sekmeler}
          <Link to={`/calisma/odak?ekran=${gecmiste ? 'gecmis' : mini === '#/odak' ? 'odak' : 'blok'}`}>Tam ekran</Link>
          <button type="button" onClick={() => miniAyarla(null)} aria-label="Kapat"><Ikon ad="sil" boy={18} /></button>
        </div>
      )}
      {sekmeli && !miniAcik && <div className="blok-sekme">{sekmeler}</div>}
      <iframe ref={ref} src={src} title="Odak" onLoad={onLoad} />
      {(yanda || gecmiste) && <aside className="blok-gecmis" aria-label="Çalışma geçmişi"><BlokGecmisi /></aside>}
    </div>
  )
}
