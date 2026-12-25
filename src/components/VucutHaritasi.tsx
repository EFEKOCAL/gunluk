// Vücut haritası kartı: bölgeler soğuktan sıcağa, ne kadar düzenli çalıştıklarına göre boyanır. Hesap: src/vucutHaritasi.ts
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useKneePain } from '../data/habits'
import { todayStr } from '../date'
import { activityDate, sportLabel, type Activity } from '../strava'
import {
  SEANSLAR, SEVIYE_ACIKLAMA, SEVIYE_AD, bolgesizSeanslar, kosuyaAlismayan, kuvvetMi, nabizsizSayisi, sonKatkilar, seansTahmini, tanimsizTurler, vucutHaritasi,
  type Bolge, type BolgeDurumu, type Seans, type SeansSecimi, type Seviye,
} from '../vucutHaritasi'

// Yüklenemezse (çevrimdışı ilk açılış) aşağıdaki düz figür kalır.
const Vucut3B = lazy(() => import('./Vucut3B').catch(() => ({ default: Yuklenemedi })))
function Yuklenemedi({ onHata }: { onHata: () => void }) {
  useEffect(onHata, [onHata])
  return <></>
}

const SECIM_KEY = 'spor_kuvvet_bolge' // data/cihazKaydi.ts listesinde: hesaba göre ayrılır
type Gorunum = 'birikim' | 'hafta'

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
  bel: { ne: 'Gövdeyi dik tutar.', isit: 'Bacak ya da çekiş antrenmanı.' },
  sirt: { ne: 'Çekme hareketlerini yapar, duruşu destekler.', isit: 'Çekiş antrenmanı, yüzme ya da kürek.' },
  gogus: { ne: 'İtme hareketlerini yapar.', isit: 'Şınav ya da göğüs presi.' },
  omuz: { ne: 'Kolu kaldırır ve taşır.', isit: 'Omuz presi ya da yüzme.' },
  kol: { ne: 'Çekme ve itmede sırtla göğse yardım eder.', isit: 'İtiş ve çekiş antrenmanları.' },
  asil: { ne: 'Baldırı topuğa bağlar. Koşunun en çok yüklediği tendon; kalınlaşmaktan çok sertleşerek uyum sağlar.', isit: 'Düzenli koşu, azar azar artan yokuş; ağır topuk kaldırma.' },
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
  const [gorunum, setGorunum] = useState<Gorunum>('birikim')
  const [secili, setSecili] = useState<Bolge | null>(null)
  const [secim, setSecim] = useState(secimOku)
  const [duz, setDuz] = useState(false) // 3B açılamadı: düz figür
  const hata = useCallback(() => setDuz(true), [])
  const [yuz, setYuz] = useState(ONDEN)
  const kart = useRef<HTMLElement>(null)
  const [bakis, setBakis] = useState({ aci: ONDEN, bolge: null as Bolge | null, n: 0 })
  const durum = useMemo(() => vucutHaritasi(acts, secim, bugun), [acts, secim, bugun])
  const kayitli = durum.filter((d) => d.seviye !== 'yok')
  if (!kayitli.length) return null

  const sev = (d: BolgeDurumu) => (gorunum === 'birikim' ? d.seviye : d.haftaSeviye)
  const deger = (d: BolgeDurumu) => (gorunum === 'birikim' ? d.puan : d.hafta)
  const sirali = [...kayitli].sort((a, b) => deger(b) - deger(a))
  const bul = (id: Bolge) => durum.find((d) => d.id === id)!
  const acik = secili && bul(secili)
  const agrili = (id: Bolge) => dizAgrisi && id === 'diztendon'
  const geride = gorunum === 'birikim' ? kosuyaAlismayan(durum) : null
  const tanimsiz = tanimsizTurler(acts, bugun)
  const kaydiYok = durum.filter((d) => d.seviye === 'yok')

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
  const renkler = Object.fromEntries(durum.map((d) => [d.id, agrili(d.id) ? '--danger' : sev(d) === 'yok' ? '--govde-3b' : `--isi-${sev(d)}`])) as Record<Bolge, string>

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
      <h2>Vücut haritası</h2>
      <div className="sekmeler kucuk" role="group" aria-label="Haritanın gösterdiği dönem">
        <button type="button" aria-pressed={gorunum === 'birikim'} onClick={() => setGorunum('birikim')}>Birikmiş düzen</button>
        <button type="button" aria-pressed={gorunum === 'hafta'} onClick={() => setGorunum('hafta')}>Son 7 gün</button>
      </div>

      {duz ? <div className="figurler">{figur(ON, 'Ön', true)}{figur(ARKA, 'Arka', false)}</div> : (
        <div className="sahne">
          <Suspense fallback={<div className="govde3b" />}>
            <Vucut3B renkler={renkler} secili={secili} bakis={bakis} etiket={acik ? `${acik.ad} · ${agrili(acik.id) ? 'ağrı' : SEVIYE_AD[sev(acik)]}` : ''} onSec={git} onHata={hata} />
          </Suspense>
        </div>
      )}

      <div className="haritaalt">
        {bul('kalp').seviye !== 'yok' && (
          <button type="button" className="kalpcip" aria-pressed={secili === 'kalp'} onClick={() => git('kalp')}>
            <svg viewBox="90 89 32 20" aria-hidden="true"><path d={KALP} fill={renk(sev(bul('kalp')))} /></svg>Kalp<small className="muted">{SEVIYE_AD[sev(bul('kalp'))]}</small>
          </button>
        )}
        {!duz && (
          <div className="sekmeler kucuk" role="group" aria-label="Bakış yönü">
            <button type="button" aria-pressed={yuz === ONDEN} onClick={() => butun(ONDEN)}>Ön</button>
            <button type="button" aria-pressed={yuz === ARKADAN} onClick={() => butun(ARKADAN)}>Arka</button>
          </div>
        )}
      </div>

      {acik ? <Ayrinti d={acik} seviye={sev(acik)} gorunum={gorunum} agrili={agrili(acik.id)} nabizsiz={acik.id === 'kalp' ? nabizsizSayisi(acts, bugun) : 0} bolgesiz={bolgesizSeanslar(acts, secim, bugun).length > 0} />
        : <p className="bolge">{geride ? `Kalbin düzenli çalışıyor, ama ${geride} koşuya henüz alışık değil. Mesafeyi nefesine göre değil, plana göre artır.` : 'Durumunu görmek için bir bölgeye dokun. Sürükleyince model döner.'}</p>}

      <div className="legend wrap">
        {(['soguk', 'serin', 'ilik', 'sicak'] as const).map((s) => <span key={s}><i className="kare" style={{ background: `var(--isi-${s})` }} />{SEVIYE_AD[s]}</span>)}
        {kaydiYok.length > 0 && <span><i className={'kare ' + (duz ? 'yok' : 'yok3b')} />Kayıt yok</span>}
      </div>
      <p className="muted" style={{ margin: 0, fontSize: '.8rem' }}>
        {gorunum === 'birikim'
          ? 'Son aylarda ne kadar düzenli çalıştığı. Kas gücünün ölçümü değil, antrenman kaydından tahmin.'
          : 'Yalnızca son 7 günde aldığı iş. Yorgunluk ya da sakatlık göstergesi değil.'}
      </p>

      {tanimsiz.length > 0 && <p className="muted" style={{ margin: '.5rem 0 0', fontSize: '.8rem' }}>{tanimsiz.map(sportLabel).join(', ')}: hangi kasları çalıştırdığı burada tanımlı değil, nabız varsa yalnızca kalbe yansıyor.</p>}

      <details>
        <summary>Tüm bölgeler</summary>
        <ul className="bolgeler">
          {[...sirali, ...kaydiYok].map((d) => (
            <li key={d.id}>
              <button type="button" aria-pressed={d.id === secili} onClick={() => { git(d.id); kart.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }}>
                <i className={'kare' + (d.seviye === 'yok' ? (duz ? ' yok' : ' yok3b') : '')} style={d.seviye === 'yok' ? undefined : { background: renk(sev(d)) }} />
                {d.ad}<small className="muted">{agrili(d.id) ? 'ağrı notun var' : SEVIYE_AD[sev(d)]}</small>
              </button>
            </li>
          ))}
        </ul>
      </details>

      <Katkilar acts={acts} secim={secim} />
      <Seanslar acts={acts} secim={secim} bugun={bugun} sec={sec} />

      <details>
        <summary>Bu nasıl hesaplanıyor?</summary>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          Her bölge kendi haftalık hedefiyle karşılaştırılır: kas ve kalpte 150 dakika orta tempo ya da 2 kuvvet seansı, tendon ve kemikte 20 km koşu.
          Nabız yalnızca kası ve kalbi etkiler; tendon ve kemik mesafeye ve tırmanışa bakar. Dik rotada kalça, ön bacak ve baldır daha çok pay alır. Tendon ve kemik daha yavaş ısınır; tendon, 10 günden uzun arada hızlı soğur.
          Hangi sporun hangi bölgeyi ne kadar çalıştırdığı uygulamanın varsayımıdır.
        </p>
        <p className="muted" style={{ fontSize: '.75rem' }}>
          3B model: <a href="https://www.z-anatomy.com" target="_blank" rel="noreferrer">Z-Anatomy</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/deed.tr" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>);
          temeli BodyParts3D © DBCLS (CC BY 4.0). <a href="https://github.com/kalpokasaugustinas/muscle-map" target="_blank" rel="noreferrer">Muscle Map</a>'in sadeleştirdiği sürümden küçültüldü ve bölgelere ayrıldı; uyarlanan model aynı lisansla paylaşılır. Baş ve diz tendonu temsilidir.
        </p>
      </details>
    </section>
  )
}

function Ayrinti({ d, seviye, gorunum, agrili, nabizsiz, bolgesiz }: { d: BolgeDurumu; seviye: Seviye; gorunum: Gorunum; agrili: boolean; nabizsiz: number; bolgesiz: boolean }) {
  const kas = d.tur === 'kas'
  const cumle =
    agrili ? 'Diz ağrısı notun var. Ağrının tam yeri bilinmediği için dizin önü işaretlendi.'
    : seviye === 'yok' ? 'Son aylarda bu bölgeyi çalıştıran bir kayıt yok. Zayıf olduğu anlamına gelmez.'
    : gorunum === 'hafta' ? (d.hafta < 0.02 ? 'Son 7 günde çalışmadı.' : seviye === 'soguk' ? 'Son 7 günde çok az çalıştı.' : 'Son 7 günde çalıştı.')
    : `${SEVIYE_ACIKLAMA[seviye][0].toLocaleUpperCase('tr-TR')}${SEVIYE_ACIKLAMA[seviye].slice(1)}. ${d.yon === 'sabit' ? '4 hafta öncesiyle aynı.' : `4 hafta öncesine göre ${d.yon === 'artıyor' ? 'arttı' : 'azaldı'}.`}`
  const kuvvetEksik = kas && gorunum === 'birikim' && d.dayaniklilik >= 0.45 && d.kuvvet < 0.2
  return (
    <div className="bolge" aria-live="polite">
      <p style={{ margin: 0 }}>
        <strong>{d.ad}</strong> · {agrili ? <span style={{ color: 'var(--danger)' }}>ağrı</span> : SEVIYE_AD[seviye]}
      </p>
      <p style={{ margin: 0 }}>{cumle}{kuvvetEksik && (bolgesiz ? ' Kuvvet kaydı görünmüyor; aşağıda bölgesi seçilmemiş ağırlık seansların var.' : ' Dayanıklılığı iyi, kuvvet çalışması eksik.')}</p>
      {!agrili && <details key={d.id}>
        <summary>Ayrıntı</summary>
        <div>
          <p>{GELISEN[d.id].ne}</p>
          {nabizsiz > 0 && <p>Son 6 haftada {nabizsiz.toLocaleString('tr-TR')} aktivitenin nabzı yok; onlar süresinden ve aynı türdeki nabızlı aktivitelerinden tahmin edildi.</p>}
          {d.seviye !== 'yok' && (kas || d.id === 'diztendon' || d.id === 'asil') && (
            <>
              <Cubuk ad={kas ? 'Dayanıklılık' : 'Koşudan'} aciklama={kas ? 'koşu gibi uzun süren işten' : d.id === 'asil' ? 'mesafe ve tırmanış' : 'mesafe'} v={d.dayaniklilik} />
              <Cubuk ad="Kuvvet" aciklama="ağırlık seanslarından" v={d.kuvvet} />
            </>
          )}
          {kas && d.dayaniklilik > 0.02 && (
            <p>
              <strong>Kas tipi:</strong>{' '}
              {(d.yuksekPay ?? 0) >= 0.4
                ? 'Yüksek nabızlı çalışman çok; yavaş liflerin yanında hızlı lifler de devreye giriyor.'
                : 'Çoğunlukla yavaş (dayanıklılık) lifleri çalışıyor.'}
              {d.kuvvet > 0.02 && ' Kuvvet seansları hızlı lifleri de çalıştırıyor.'}
              <small className="muted">Antrenman lif tipini pek değiştirmez; var olan lifi daha dayanıklı ya da daha kalın yapar.</small>
            </p>
          )}
          {seviye !== 'sicak' && <p><strong>Isıtmak için:</strong> {GELISEN[d.id].isit}</p>}
        </div>
      </details>}
    </div>
  )
}

function Cubuk({ ad, aciklama, v }: { ad: string; aciklama: string; v: number }) {
  const pct = Math.min(100, Math.round(v * 100))
  return (
    <div className="cubuk">
      <span>{ad} <small className="muted">{aciklama}</small></span>
      <span className="ray" role="img" aria-label={`${ad}: haftalık hedefin yüzde ${pct} kadarı`}><i style={{ width: `${pct}%` }} /></span>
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
function Katkilar({ acts, secim }: { acts: Activity[]; secim: SeansSecimi }) {
  const son = useMemo(() => sonKatkilar(acts, secim, 8), [acts, secim])
  return (
    <details>
      <summary>Son aktivitelerin nereyi çalıştırdı?</summary>
      <ul className="katkilar">
        {son.map(({ a, nabizli, bolgeler }) => (
          <li key={a.id}>
            <span>{a.name ?? sportLabel(a.sport_type)}</span>
            <small className="muted">{new Date(a.start_date_local).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} · {sportLabel(a.sport_type)}{!nabizli && ' · nabız yok, süreden tahmin'}</small>
            <small>{bolgeler.length ? bolgeler.slice(0, 5).map((b) => b.ad).join(', ') : 'Haritaya yansıyacak kadar uzun değil ya da bölgesi belli değil.'}</small>
          </li>
        ))}
      </ul>
    </details>
  )
}
