// Vücut haritası kartı: "Şu an" (son 7 günün işi) ve "Gelişim" (düzenli haftaların getirdiği aşama). Hesap: src/vucutHaritasi.ts
// Geniş ekranda iki gövde yan yana, telefonda düğmeyle tek gövde.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useHabitLogs, useHabits, useKneePain } from '../data/habits'
import { addDays, todayStr } from '../date'
import { useGenis } from '../genis'
import { activityDate, sportLabel, type Activity } from '../strava'
import {
  ASAMA_AD, ASAMA_KISA, SEANSLAR, SEVIYE_AD, bolgesizSeanslar, kosuyaAlismayan, kuvvetMi, nabizsizSayisi, nitelikler, sonKatkilar, seansTahmini, tanimsizTurler, vucutHaritasi,
  type Bolge, type BolgeDurumu, type Ilerleme, type Seans, type SeansSecimi, type Seviye,
} from '../vucutHaritasi'

// Yüklenemezse (çevrimdışı ilk açılış) aşağıdaki düz figür kalır.
const Vucut3B = lazy(() => import('./Vucut3B').catch(() => ({ default: Yuklenemedi })))
function Yuklenemedi({ onHata }: { onHata: () => void }) {
  useEffect(onHata, [onHata])
  return <></>
}

const SECIM_KEY = 'spor_kuvvet_bolge' // data/cihazKaydi.ts listesinde: hesaba göre ayrılır
type Gorunum = 'gelisim' | 'simdi'

export function secimOku(): SeansSecimi {
  try {
    const v = JSON.parse(localStorage.getItem(SECIM_KEY) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}

// Sağ yarı çizilir, sol yarı aynasıdır (orta çizgi x = 100).
const GOVDE = 'M100 50 L109 50 L110 64 C116 71 130 73 140 78 C150 83 154 94 155 108 C157 124 160 138 163 152 C167 170 171 186 174 204 C177 212 177 222 173 230 C170 233 167 231 166 224 C164 214 163 206 161 198 C154 180 148 164 145 148 C142 136 140 126 138 118 C136 134 133 146 131 158 C131 172 136 184 138 200 C141 224 138 250 134 274 C132 286 133 292 134 302 C137 322 133 346 127 370 C125 380 125 388 128 396 C130 402 124 405 116 405 C110 405 109 400 110 392 C111 372 108 350 107 330 C106 314 107 300 107 288 C106 262 103 236 101 214 L100 212 Z'
const OMUZ = 'M124 74 C138 75 151 82 153 98 C153 104 152 108 150 110 C145 104 138 98 134 90 C131 84 127 79 124 74 Z'
const KOL = 'M140 108 C146 108 151 112 153 118 C155 128 156 138 157 146 C152 148 148 146 146 142 C143 130 140 120 140 108 Z M149 152 C153 152 157 152 160 154 C164 168 167 182 169 196 C167 199 164 198 163 196 C157 182 152 168 149 152 Z'
type Sekil = [Bolge, string]
const ON: Sekil[] = [
  ['omuz', OMUZ],
  ['kol', KOL],
  ['gogus', 'M102 82 C112 78 122 78 128 84 C134 92 138 100 138 106 C132 116 114 118 102 110 Z'],
  ['karin', 'M102 116 C110 120 118 120 126 117 C127 132 125 146 125 158 C124 174 113 190 102 202 Z'],
  ['onbacak', 'M106 214 C114 206 128 196 134 198 C138 222 135 248 130 268 C128 276 124 280 120 276 C112 268 107 240 106 214 Z'],
  ['diztendon', 'M120 279 C126 279 128 284 127 290 C126 296 124 300 123 309 L117 309 C116 300 114 296 113 290 C112 284 114 279 120 279 Z'],
  ['kaval', 'M116 313 L123 313 C125 330 122 354 119 382 L114 382 C113 356 112 334 116 313 Z'],
]
const ARKA: Sekil[] = [
  ['omuz', OMUZ],
  ['kol', KOL],
  ['sirt', 'M102 62 L108 66 C114 74 124 76 131 82 C137 92 138 106 136 120 C132 134 122 146 108 152 L102 152 Z'],
  ['bel', 'M102 156 L109 156 C118 152 124 148 129 144 C128 154 128 162 129 171 C122 176 112 180 102 185 Z'],
  ['kalca', 'M102 190 C112 180 128 176 134 184 C139 198 138 212 132 218 C122 224 108 224 102 216 Z'],
  ['arkabacak', 'M106 226 C116 230 128 228 136 222 C137 242 134 262 130 280 C124 286 112 286 109 278 C106 260 105 242 106 226 Z'],
  ['baldir', 'M110 294 C118 290 128 292 133 300 C136 320 132 340 126 352 C120 356 114 354 111 348 C108 330 108 310 110 294 Z'],
  ['asil', 'M114 357 L124 357 C122 368 121 380 123 394 L114 394 C115 380 115 368 114 357 Z'],
]
const KALP = 'M106 107 C98 101 96 96 99 93 C102 90 105 92 106 95 C107 92 110 90 113 93 C116 96 114 101 106 107 Z'

const GELISEN: Record<Bolge, { ne: string; isit: string }> = {
  kalp: { ne: 'Her atımda daha çok kan pompalamaya, aynı tempoda daha düşük nabızla çalışmaya uyum sağlar.', isit: 'Haftaya yayılmış kolay koşu, bisiklet ya da yüzme.' },
  baldir: { ne: 'Koşuda her adımda seni iten kas.', isit: 'Kolay koşu; kuvvet için ayakta topuk kaldırma.' },
  onbacak: { ne: 'Dizi taşır, yere basışı ve yokuş aşağıyı frenler.', isit: 'Koşu ve bisiklet; kuvvet için squat.' },
  arkabacak: { ne: 'Bacağı geriye çeker, hızlanınca daha çok çalışır.', isit: 'Koşu; kuvvet için ağırlıkla öne eğilme (deadlift türleri).' },
  kalca: { ne: 'Gövdeyi dengede tutar, yokuşta iter.', isit: 'Yokuş ve bisiklet; kuvvet için squat, kalça köprüsü.' },
  karin: { ne: 'Koşarken gövdenin sallanmasını azaltır.', isit: 'Haftada 2 kısa karın çalışması.' },
  bel: { ne: 'Gövdeyi dik tutar.', isit: 'Bacak ya da karın antrenmanı.' },
  sirt: { ne: 'Çekme hareketlerini yapar, duruşu destekler.', isit: 'Çekiş antrenmanı, yüzme ya da kürek.' },
  gogus: { ne: 'İtme hareketlerini yapar.', isit: 'Şınav ya da göğüs presi.' },
  omuz: { ne: 'Kolu kaldırır ve taşır.', isit: 'Omuz presi ya da yüzme.' },
  kol: { ne: 'Çekme ve itmede sırtla göğse yardım eder.', isit: 'İtiş ve çekiş antrenmanları.' },
  asil: { ne: 'Baldırı topuğa bağlar. Koşuda her adımın yükünü taşır; kalınlaşmaktan çok sertleşerek uyum sağlar.', isit: 'Düzenli, azar azar artan koşu.' },
  diztendon: { ne: 'Diz kapağını kaval kemiğine bağlar. Koşunun onu geliştirdiğine dair kanıt zayıf; ağır bacak kuvvetininki daha sağlam.', isit: 'Haftada 1–2 bacak kuvveti.' },
  kaval: { ne: 'Yere her basışın yükünü taşıyan kemik. Haftalar değil aylar içinde uyum sağlar.', isit: 'Düzenli, azar azar artan koşu.' },
}

// Bölgeye bakış açısı (radyan): önden 0, arkadan π; hafif yandan daha hacimli görünür.
const ONDEN = -0.35
const ARKADAN = Math.PI - 0.35
const ARKADA: Bolge[] = ['sirt', 'bel', 'kalca', 'arkabacak', 'baldir', 'asil']

const renk = (s: Seviye) => (s === 'yok' ? 'url(#harita-yok)' : `var(--isi-${s})`)

export default function VucutHaritasi({ acts }: { acts: Activity[] }) {
  const bugun = todayStr()
  const diz = useKneePain(bugun)
  return <Harita acts={acts} bugun={bugun} dizAgrisi={(diz.data?.active.length ?? 0) > 0} />
}

export function Harita({ acts, bugun, dizAgrisi }: { acts: Activity[]; bugun: string; dizAgrisi: boolean }) {
  const [gorunum, setGorunum] = useState<Gorunum>('gelisim')
  const [secili, setSecili] = useState<Bolge | null>(null)
  const [secim, setSecim] = useState(secimOku)
  const [duz, setDuz] = useState(false) // 3B açılamadı: düz figür
  const hata = useCallback(() => setDuz(true), [])
  const [yuz, setYuz] = useState(ONDEN)
  const kart = useRef<HTMLElement>(null)
  const genis = useGenis()
  const [bakis, setBakis] = useState({ aci: ONDEN, bolge: null as Bolge | null, n: 0 })
  const durum = useMemo(() => vucutHaritasi(acts, secim, bugun), [acts, secim, bugun])
  const nitelik = useMemo(() => nitelikler(acts, bugun), [acts, bugun])
  if (durum.every((d) => d.asama === 'yok')) return null

  const ikili = genis && !duz // iki gövde yan yana
  const gorunumler: Gorunum[] = ikili ? ['simdi', 'gelisim'] : [gorunum]
  const sevG = (d: BolgeDurumu, g: Gorunum) => (g === 'gelisim' ? d.asama : d.simdiSeviye)
  const adG = (s: Seviye, g: Gorunum, kisa = false) => (g === 'gelisim' ? (kisa ? ASAMA_KISA : ASAMA_AD) : SEVIYE_AD)[s]
  const sev = (d: BolgeDurumu) => sevG(d, gorunum)
  const sirali = durum.filter((d) => d.asama !== 'yok').sort((a, b) => (ikili || gorunum === 'gelisim' ? b.duzenli - a.duzenli || b.simdi - a.simdi : b.simdi - a.simdi))
  const bul = (id: Bolge) => durum.find((d) => d.id === id)!
  const acik = secili && bul(secili)
  const agrili = (id: Bolge) => dizAgrisi && id === 'diztendon'
  const geride = kosuyaAlismayan(durum)
  const tanimsiz = tanimsizTurler(acts, bugun)
  const kaydiYok = durum.filter((d) => d.asama === 'yok')

  // Geniş ekranda iki grup: kas ve kalp haftalarda, tendon ve kemik aylarda uyum sağlar; aradaki fark yan yana görülsün.
  const hepsi = [...sirali, ...kaydiYok]
  const yavas = (d: BolgeDurumu) => ['asil', 'diztendon', 'kaval'].includes(d.id)
  const bolgeGruplari: [string, string, BolgeDurumu[]][] = genis
    ? [['Tendon ve kemik', 'Aylar içinde uyum sağlar; koşu mesafeni bunlar sınırlar.', hepsi.filter(yavas)], ['Kalp ve kaslar', 'Haftalar içinde uyum sağlar.', hepsi.filter((d) => !yavas(d))]]
    : [['Tüm bölgeler', '', hepsi]]

  function sec(a: Activity, s: Seans | null) {
    const yeni = { ...secim }
    if (s) yeni[a.id] = s
    else delete yeni[a.id]
    setSecim(yeni)
    try { localStorage.setItem(SECIM_KEY, JSON.stringify(yeni)) } catch { /* depolama kapalı: bu oturumda geçerli */ }
  }

  const bak = (aci: number, bolge: Bolge | null) => setBakis((b) => ({ aci, bolge, n: b.n + 1 }))
  const git = (id: Bolge) => { setYuz(ARKADA.includes(id) ? ARKADAN : ONDEN); setSecili(id); bak(ARKADA.includes(id) ? ARKADAN : ONDEN, id === 'kalp' ? null : id) }
  const butun = (aci: number) => { setYuz(aci); setSecili(null); bak(aci, null) }
  const renkler = gorunumler.map((g) => Object.fromEntries(durum.map((d) => {
    const s = sevG(d, g)
    return [d.id, agrili(d.id) ? '--danger' : s === 'yok' ? '--govde-3b' : `--isi-${s}`]
  })) as Record<Bolge, string>)

  const sekil = ([id, d]: Sekil) => (
    <path
      key={id} d={d} data-bolge={id} fill={renk(sev(bul(id)))} onClick={() => setSecili(id)}
      className={(id === secili ? 'secili' : '') + (agrili(id) ? ' agrili' : '')}
    />
  )
  const figur = (sekiller: Sekil[], ad: string, on: boolean) => (
    <figure>
      <svg viewBox="20 4 160 408" aria-hidden="true">
        <defs>
          <pattern id="harita-yok" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill="var(--card)" /><rect width="1.4" height="5" fill="var(--border)" />
          </pattern>
        </defs>
        <ellipse className="govde" cx="100" cy="31" rx="16" ry="21" />
        {['', 'translate(200 0) scale(-1 1)'].map((t) => (
          <g key={t} transform={t || undefined}><path className="govde" d={GOVDE} />{sekiller.map(sekil)}</g>
        ))}
        {on && <path d={KALP} data-bolge="kalp" fill={renk(sev(bul('kalp')))} onClick={() => setSecili('kalp')} className={'kalp' + (secili === 'kalp' ? ' secili' : '')} />}
      </svg>
      <figcaption>{ad}</figcaption>
    </figure>
  )

  return (
    <section className="card harita" ref={kart}>
      <div className="h-model">
      <h2>Vücut haritası</h2>
      {ikili ? (
        <div className="ikibaslik">
          {gorunumler.map((g) => <p key={g}><strong>{g === 'simdi' ? 'Şu an' : 'Gelişim'}</strong>{acik ? `${acik.ad}: ${agrili(acik.id) ? 'ağrı' : adG(sevG(acik, g), g, true)}` : g === 'simdi' ? 'son 7 günde çalışan' : 'haftalar ve aylar içinde yerleşen'}</p>)}
        </div>
      ) : (
        <div className="sekmeler kucuk" role="group" aria-label="Haritanın gösterdiği">
          <button type="button" aria-pressed={gorunum === 'simdi'} onClick={() => setGorunum('simdi')}>Şu an</button>
          <button type="button" aria-pressed={gorunum === 'gelisim'} onClick={() => setGorunum('gelisim')}>Gelişim</button>
        </div>
      )}

      {duz ? <div className="figurler">{figur(ON, 'Ön', true)}{figur(ARKA, 'Arka', false)}</div> : (
        <div className={'sahne' + (ikili ? ' ikili' : '')}>
          <Suspense fallback={<div className="govde3b" />}>
            <Vucut3B key={gorunumler.length} renkler={renkler} secili={secili} bakis={bakis} etiketler={gorunumler.map((g) => (acik ? `${acik.ad} · ${agrili(acik.id) ? 'ağrı' : adG(sevG(acik, g), g, true)}` : ''))} onSec={git} onHata={hata} />
          </Suspense>
        </div>
      )}

      <div className="haritaalt">
        {bul('kalp').asama !== 'yok' && (
          <button type="button" className="kalpcip" aria-pressed={secili === 'kalp'} onClick={() => git('kalp')}>
            <svg viewBox="90 89 32 20" aria-hidden="true"><path d={KALP} fill={renk(sevG(bul('kalp'), gorunumler.at(-1)!))} /></svg>Kalp<small className="muted">{gorunumler.map((g) => adG(sevG(bul('kalp'), g), g, true)).join(' · ')}</small>
          </button>
        )}
        {!duz && (
          <div className="sekmeler kucuk" role="group" aria-label="Bakış yönü">
            <button type="button" aria-pressed={yuz === ONDEN} onClick={() => butun(ONDEN)}>Ön</button>
            <button type="button" aria-pressed={yuz === ARKADAN} onClick={() => butun(ARKADAN)}>Arka</button>
          </div>
        )}
      </div>
      </div>

      <div className="h-durum">
      {acik ? <Ayrinti d={acik} agrili={agrili(acik.id)} nabizsiz={acik.id === 'kalp' ? nabizsizSayisi(acts, bugun) : 0} bolgesiz={bolgesizSeanslar(acts, secim, bugun).length > 0} />
        : <p className="bolge">{geride ? `Kalbin gelişiyor, ama ${geride} koşuya henüz alışık değil. Mesafeyi nefesine göre değil, plana göre artır.` : 'Durumunu görmek için bir bölgeye dokun. Sürükleyince model döner.'}</p>}

      {gorunumler.map((g) => (
        <div key={g} className="legend wrap">
          {ikili && <b>{g === 'simdi' ? 'Şu an' : 'Gelişim'}</b>}
          {(['soguk', 'serin', 'ilik', 'sicak'] as const).map((s) => <span key={s}><i className="kare" style={{ background: `var(--isi-${s})` }} />{adG(s, g, true)}</span>)}
        </div>
      ))}
      <p className="muted" style={{ margin: 0, fontSize: '.8rem' }}>
        {gorunumler.includes('gelisim')
          ? 'Gelişim, değişimin araştırmalarda görüldüğü süre kadar düzenli çalışıp çalışmadığını gösterir. Vücudunun ölçümü değildir.'
          : 'Yalnızca son 7 günde aldığı iş. Yorgunluk ya da sakatlık göstergesi değil.'}
      </p>
      <Nitelikler n={nitelik} bugun={bugun} />

      {tanimsiz.length > 0 && <p className="muted" style={{ margin: '.5rem 0 0', fontSize: '.8rem' }}>{tanimsiz.map(sportLabel).join(', ')}: hangi kasları çalıştırdığı burada tanımlı değil, nabız varsa yalnızca kalbe yansıyor.</p>}
      </div>

      <div className="h-bolge">
      {bolgeGruplari.map(([baslik, not, liste]) => <Bolum key={baslik} acik={genis} baslik={baslik}>
        {not && <p className="aciklama">{not}{ikili && baslik === 'Tendon ve kemik' && ' Soldaki kare şu an, sağdaki gelişim.'}</p>}
        <ul className="bolgeler">
          {liste.map((d) => (
            <li key={d.id}>
              <button type="button" aria-pressed={d.id === secili} onClick={() => { git(d.id); if (!genis) kart.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }}>
                {gorunumler.map((g) => <i key={g} className={'kare' + (d.asama === 'yok' ? (duz ? ' yok' : ' yok3b') : '')} style={d.asama === 'yok' ? undefined : { background: renk(sevG(d, g)) }} />)}
                {d.ad}<small className="muted">{agrili(d.id) ? 'ağrı notun var' : adG(sevG(d, gorunumler.at(-1)!), gorunumler.at(-1)!, true)}</small>
              </button>
            </li>
          ))}
        </ul>
      </Bolum>)}
      </div>

      <div className="h-neden">
      <Katkilar acts={acts} secim={secim} genis={genis} />
      <Seanslar acts={acts} secim={secim} bugun={bugun} sec={sec} />

      <details>
        <summary>Bu nasıl hesaplanıyor?</summary>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          <strong>Gelişim:</strong> Düzenli hafta, bölgeyi en az 2 gün ve günde en az 20 dakika çalıştırdığın haftadır; yalnızca yardımcı olarak çalışan bölge son aşamaya çıkmaz.
          Kas ve kalp 4 düzenli haftada "değişim olası", 12 haftada "yerleşiyor" olur; tendon ve kemik 12 ve 26 haftada. Eksik geçen her hafta kas ve kalpte 2, tendon ve kemikte 3 hafta geri götürür; uzun süredir düzenliysen iki haftalık ara aşamanı düşürmez.
          Tendon ve kemiği koşu geliştirir; diz tendonunu ayrıca bacak kuvveti, Aşil'i ayrıca gym defterindeki topuk kaldırma.
        </p>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          <strong>Şu an:</strong> Son 7 günün işi haftalık hedefe bölünür: kas ve kalpte 150 dakika orta tempo ya da 10 set (gym defteri yoksa 2 kuvvet seansı), tendon ve kemikte 20 km koşu.
        </p>
        <p className="muted" style={{ fontSize: '.75rem' }}>
          3B model: <a href="https://www.z-anatomy.com" target="_blank" rel="noreferrer">Z-Anatomy</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.tr" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>);
          temeli BodyParts3D © DBCLS (CC BY 4.0). <a href="https://github.com/kalpokasaugustinas/muscle-map" target="_blank" rel="noreferrer">Muscle Map</a>'in sadeleştirdiği sürümden küçültüldü ve bölgelere ayrıldı; uyarlanan model aynı lisansla paylaşılır. Baş ve diz tendonu temsilidir.
        </p>
      </details>
      </div>
    </section>
  )
}

// Telefonda katlanır, geniş ekranda hep açık bölüm.
function Bolum({ acik, baslik, children }: { acik: boolean; baslik: string; children: ReactNode }) {
  if (acik) return <div className="h-acik"><h3>{baslik}</h3>{children}</div>
  return <details><summary>{baslik}</summary>{children}</details>
}

const ASAMA_CUMLE: Record<Exclude<Seviye, 'yok'>, string> = {
  soguk: 'Düzenli çalışma başlamadı ya da uzun arada sıfırlandı.',
  serin: 'Düzen birikiyor; araştırmalarda değişimin görüldüğü süreye henüz gelmedin.',
  ilik: 'Araştırmalarda değişimin görüldüğü süreyi geçtin.',
  sicak: 'Uzun süredir düzenli; kazandığın yerleşiyor.',
}

function Ayrinti({ d, agrili, nabizsiz, bolgesiz }: { d: BolgeDurumu; agrili: boolean; nabizsiz: number; bolgesiz: boolean }) {
  const kas = d.tur === 'kas'
  const kuvvetEksik = kas && (d.asama === 'ilik' || d.asama === 'sicak') && !d.kuvvetGun
  return (
    <div className="bolge" aria-live="polite">
      <p style={{ margin: 0 }}><strong>{d.ad}</strong> · {agrili ? <span style={{ color: 'var(--danger)' }}>ağrı</span> : ASAMA_AD[d.asama]}</p>
      {agrili ? <p style={{ margin: 0 }}>Diz ağrısı notun var. Ağrının tam yeri bilinmediği için dizin önü işaretlendi.</p>
        : d.asama === 'yok' ? <p style={{ margin: 0 }}>Son 6 ayda bu bölgeyi çalıştıran bir kayıt yok. Zayıf olduğu anlamına gelmez.</p>
        : (
          <>
            <p style={{ margin: 0 }}>
              {ASAMA_CUMLE[d.asama]} Son 7 gün: {SEVIYE_AD[d.simdiSeviye].toLocaleLowerCase('tr-TR')}.
              {d.zorlandi && ' Son iki günde tükenişe yakın çalıştı (ortalama RPE 9+); toparlanması 48 saate uzayabilir.'}
              {kuvvetEksik && (bolgesiz ? ' Kuvvet kaydı görünmüyor; aşağıda bölgesi seçilmemiş ağırlık seansların var.' : ' Son 4 haftada kuvvet çalışması yok.')}
            </p>
            <Cizgi i={{ ...d, hafta: d.duzenli }} />
          </>
        )}
      {!agrili && <details key={d.id}>
        <summary>Ayrıntı</summary>
        <div>
          <p>{GELISEN[d.id].ne}</p>
          {d.asama !== 'yok' && <p>Son 4 haftada {d.hareketGun} gün {d.tur === 'tendon' || d.tur === 'kemik' ? 'koşuyla' : 'hareketle'}{kas || d.id === 'diztendon' ? `, ${d.kuvvetGun} gün kuvvetle` : ''} çalıştı.</p>}
          {nabizsiz > 0 && <p>Son 6 haftada {nabizsiz.toLocaleString('tr-TR')} aktivitenin nabzı yok; onlar süresinden ve aynı türdeki nabızlı aktivitelerinden tahmin edildi.</p>}
          {kas && d.hareketGun > 0 && (
            <p>
              <strong>Kas tipi:</strong> Kolay tempo çoğunlukla yavaş (dayanıklılık) lifleri, yüksek tempo ve ağırlık hızlı lifleri de çalıştırır.
              <small className="muted">Antrenman lif tipini pek değiştirmez; var olan lifi daha dayanıklı ya da daha kalın yapar.</small>
            </p>
          )}
          {d.asama !== 'sicak' && <p><strong>Geliştirmek için:</strong> {GELISEN[d.id].isit}</p>}
        </div>
      </details>}
    </div>
  )
}

// Düzenli haftaların ilerleyişi: çentik, değişimin görülebildiği süre; çizginin sonu yerleşme.
function Cizgi({ i }: { i: Pick<Ilerleme, 'hafta' | 'toplam' | 'esik'> }) {
  const [a, b] = i.esik
  const yazi = i.hafta >= b ? `${b} düzenli haftayı tamamladın` : `${i.hafta} düzenli hafta · ${i.hafta < a ? `değişim için ${a}` : `yerleşme için ${b}`}`
  return (
    <div className="ilerleme">
      <span className="ray" aria-hidden="true"><i style={{ width: `${Math.min(100, (i.hafta / b) * 100)}%` }} /><b style={{ left: `${(a / b) * 100}%` }} /></span>
      <small className="muted">{yazi} · son 1 yılın {i.toplam} haftası düzenli</small>
    </div>
  )
}

// Bütün vücuda ait üç nitelik; bir kasa boyanmaz. Esneklik Strava'da görünmez, adı esneklik/yoga olan hedefin kayıtlarından gelir.
function Nitelikler({ n, bugun }: { n: { dayaniklilik: Ilerleme; hiz: Ilerleme }; bugun: string }) {
  const hedefler = useHabits().data
  const kayitlar = useHabitLogs(addDays(bugun, -6), bugun).data
  const esneme = hedefler?.filter((h) => /esne|yoga|mobil/.test(h.title.toLocaleLowerCase('tr-TR'))) ?? []
  const gun = new Set(kayitlar?.filter((k) => k.value > 0 && esneme.some((h) => h.id === k.habit_id)).map((k) => k.date)).size
  return (
    <div className="nitelikler">
      <div><p><strong>Dayanıklılık</strong><span>{ASAMA_KISA[n.dayaniklilik.asama]}</span></p><Cizgi i={n.dayaniklilik} /></div>
      <div><p><strong>Hız</strong><span>{ASAMA_KISA[n.hiz.asama]}</span></p>
        {n.hiz.hafta > 0 ? <Cizgi i={n.hiz} /> : <small className="muted">Haftada 2 gün, en az 10'ar dakika yüksek nabız (Z4–Z5) düzeni yok. Acelesi de yok: önce düzenli koşu.</small>}</div>
      <div><p><strong>Esneklik</strong>{esneme.length > 0 && <span>bu hafta {gun} gün</span>}</p>
        <small className="muted">{esneme.length > 0 ? 'Kas başına haftada toplam 10 dakika yeterli; fazlası ek yarar göstermedi.' : <>Strava'da görünmüyor. <Link to="/hedefler">Hedefler</Link>'e adında "esneklik" ya da "yoga" geçen bir hedef eklersen burada sayılır.</>}</small></div>
    </div>
  )
}

// Strava ağırlık seansında hangi bölgenin çalıştığını göndermez: adından anlaşılmayanlar burada seçilir.
function Seanslar({ acts, secim, bugun, sec }: { acts: Activity[]; secim: SeansSecimi; bugun: string; sec: (a: Activity, s: Seans | null) => void }) {
  const eksik = useMemo(() => bolgesizSeanslar(acts, secim, bugun), [acts, secim, bugun])
  const secilmis = useMemo(() => acts.filter((a) => kuvvetMi(a) && secim[a.id]).slice(0, 5), [acts, secim])
  if (!eksik.length && !secilmis.length) return null
  const tarih = (a: Activity) => new Date(a.start_date_local).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
  const satir = (a: Activity) => (
    <div key={a.id} style={{ marginTop: '.6rem' }}>
      <p style={{ margin: '0 0 .3rem' }}>{a.name ?? 'Antrenman'} <small className="muted">{tarih(a)}</small></p>
      <div className="chips" role="group" aria-label={`${a.name ?? 'Antrenman'} ${activityDate(a)}: çalışan bölge`}>
        {SEANSLAR.map((s) => {
          const on = secim[a.id] === s.id
          return <button key={s.id} type="button" className={on ? 'active' : ''} aria-pressed={on} onClick={() => sec(a, on && !seansTahmini(a.name) ? null : s.id)}>{s.ad}</button>
        })}
      </div>
    </div>
  )
  return (
    <details>
      <summary>{eksik.length ? `${eksik.length.toLocaleString('tr-TR')} ağırlık seansında çalışan bölge belli değil` : 'Ağırlık seanslarının bölgeleri'}</summary>
      <div>
        <p className="muted" style={{ margin: 0, fontSize: '.8rem' }}>Strava hangi hareketi yaptığını göndermiyor. Seçmediğin seans haritaya girmez. Seçim bu cihazda saklanır.</p>
        {eksik.slice(0, 5).map(satir)}
        {secilmis.map(satir)}
      </div>
    </details>
  )
}

// Hangi aktivite nereyi çalıştırdı: son 8 aktivite.
function Katkilar({ acts, secim, genis }: { acts: Activity[]; secim: SeansSecimi; genis: boolean }) {
  const son = useMemo(() => sonKatkilar(acts, secim, genis ? 4 : 8), [acts, secim, genis])
  return (
    <Bolum acik={genis} baslik="Son aktivitelerin nereyi çalıştırdı?">
      <ul className="katkilar">
        {son.map(({ a, nabizli, bolgeler }) => (
          <li key={a.id}>
            <span>{a.name ?? sportLabel(a.sport_type)}</span>
            <small className="muted">{new Date(a.start_date_local).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} · {sportLabel(a.sport_type)}{!nabizli && ' · nabız yok, süreden tahmin'}</small>
            <small>{bolgeler.length ? bolgeler.slice(0, 5).map((b) => b.ad).join(', ') : 'Haritaya yansıyacak kadar uzun değil ya da bölgesi belli değil.'}</small>
          </li>
        ))}
      </ul>
    </Bolum>
  )
}
