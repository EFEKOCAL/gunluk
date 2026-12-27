// Gym defteri: salonda anlık kayıt (hareket, kg, tekrar, isteğe bağlı RPE). Strava aktivitesi sonradan aynı günün seansına bağlanır.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAllActivities } from '../data/plan'
import GymOzet from '../components/GymOzet'
import { useKneePain } from '../data/habits'
import { useDeleteGym, useGym, useSaveGym } from '../data/gym'
import { addDays, formatDate, todayStr } from '../date'
import { fmtDuration } from '../format'
import { EK_AGIRLIK, GRUP_BOLGE, HAREKETLER, PROGRAM, alternatifler, bosMu, bosSet, doluSetler, eslestir, gecenSefer, gunHareketleri, gunPlani, hareketOzeti, ortRpe, rpeYaz, setSayisi, setYazisi, siradakiGun, tanimi, type GymSeans, type GymSet, type Hareket } from '../gym'
import { activityDate } from '../strava'

const TASLAK = 'gym_taslak' // kaydedilene kadar: uygulama kapansa da yazılanlar durur
const taslakOku = (): GymSeans | null => {
  try {
    const g = JSON.parse(localStorage.getItem(TASLAK) ?? 'null')
    return g && typeof g.id === 'string' && Array.isArray(g.exercises) ? g : null
  } catch {
    return null
  }
}
const sayiOku = (t: string): number | null => {
  const n = Number(t.replace(',', '.'))
  return t.trim() === '' || !Number.isFinite(n) || n < 0 ? null : n
}

export default function GymDefteri() {
  const [params] = useSearchParams()
  const gym = useGym()
  const acts = useAllActivities()
  if (gym.error) return <section className="card"><p className="error">{gym.error.message}</p><button onClick={() => gym.refetch()}>Tekrar dene</button></section>
  if (!gym.data || acts.isPending) return <p className="muted center">Yükleniyor…</p>

  // Adres: ?seans=kimlik (var olan), ?aktivite=id (Strava'dan gelen seansın defteri) ya da boş (bugünün süren seansı, yoksa yeni).
  const aktivite = acts.data?.find((a) => String(a.id) === params.get('aktivite'))
  const bugun = todayStr()
  const taslak = taslakOku()
  const istenen = params.get('seans')
  const acikMi = (g: GymSeans) => Date.now() - Date.parse(g.started_at) < 6 * 3_600_000 // 6 saatten eski seans bitmiş sayılır
  const seans: GymSeans =
    (istenen ? (taslak?.id === istenen ? taslak : gym.data.find((g) => g.id === istenen)) : undefined) ??
    (aktivite ? undefined : (taslak && acikMi(taslak) ? taslak : gym.data.find((g) => g.date === bugun && acikMi(g)))) ??
    { id: crypto.randomUUID(), date: aktivite ? activityDate(aktivite) : bugun, started_at: (aktivite ? new Date(aktivite.start_date_local) : new Date()).toISOString(), exercises: [] }
  return <Defter key={istenen ?? params.get('aktivite') ?? 'simdi'} ilk={seans} hepsi={gym.data} />
}

function Defter({ ilk, hepsi }: { ilk: GymSeans; hepsi: GymSeans[] }) {
  const [g, setG] = useState(ilk)
  const kaydet = useSaveGym()
  const sil = useDeleteGym()
  const git = useNavigate()
  const acts = useAllActivities().data ?? []
  const [ekle, setEkle] = useState(ilk.exercises.length === 0)
  const [acik, setAcik] = useState<string | null>(ilk.exercises.at(-1)?.ad ?? null) // açık duran hareket; öbürleri tek satır özet
  const son = useRef({ g, kirli: false })

  function yaz() {
    if (!son.current.kirli) return
    son.current.kirli = false
    const giden = son.current.g
    kaydet.mutate(giden, {
      onSuccess: () => { if (!son.current.kirli && taslakOku()?.id === giden.id) localStorage.removeItem(TASLAK) },
      onError: () => { son.current.kirli = true },
    })
  }
  const yazRef = useRef(yaz)
  yazRef.current = yaz

  function degis(exercises: Hareket[]) {
    const yeni = { ...g, exercises }
    setG(yeni)
    son.current = { g: yeni, kirli: true }
    try { localStorage.setItem(TASLAK, JSON.stringify(yeni)) } catch { /* depolama dolu: yine de kaydedilir */ }
  }
  // Yazmayı bırakınca ve ekran kapanınca kaydedilir.
  useEffect(() => {
    const t = setTimeout(() => yazRef.current(), 1500)
    return () => clearTimeout(t)
  }, [g])
  useEffect(() => {
    const gizlendi = () => { if (document.visibilityState === 'hidden') yazRef.current() }
    document.addEventListener('visibilitychange', gizlendi)
    return () => { document.removeEventListener('visibilitychange', gizlendi); yazRef.current() }
  }, [])

  const rpe = ortRpe(g.exercises.flatMap((x) => x.setler))
  // Hiç set yapılmadıysa hareketin yerine geçer; yapıldıysa yapılanlar kalır, yenisi altına kalan setlerle açılır.
  function yerineKoy(i: number, ad: string) {
    const x = g.exercises[i]
    const biten = doluSetler(x)
    const yeni: Hareket = { ...tanimi(ad), hedef: x.hedef, setler: Array.from({ length: Math.max(1, x.setler.length - biten.length) }, bosSet) }
    degis(g.exercises.flatMap((y) => (y !== x ? [y] : biten.length ? [{ ...x, setler: biten }, yeni] : [yeni])))
    setAcik(ad)
  }
  const hareketDegis = (i: number, x: Hareket) => degis(g.exercises.map((y, j) => (j === i ? x : y)))
  const eslesen = useMemo(() => eslestir(acts, [...hepsi.filter((x) => x.id !== g.id), g]).get(g.id), [acts, hepsi, g])

  function bitir() {
    const temiz = g.exercises.map((x) => ({ ...x, setler: doluSetler(x) })).filter((x) => x.setler.length)
    if (!temiz.length) {
      son.current.kirli = false
      localStorage.removeItem(TASLAK)
      if (hepsi.some((x) => x.id === g.id)) sil.mutate(g.id)
    } else {
      degis(temiz)
      yaz()
    }
    git('/spor?sekme=bugun')
  }

  return (
    <div className="gym">
      <p className="muted" style={{ margin: '0 0 .75rem' }}>
        {g.date === todayStr() ? 'Bugün' : formatDate(g.date)} · {setSayisi(g)} set{rpe != null && ` · ortalama RPE ${rpeYaz(rpe)}`}
        {eslesen ? ` · Strava: ${fmtDuration(eslesen.moving_time_s ?? 0)}${eslesen.avg_hr ? `, ortalama ${Math.round(eslesen.avg_hr)} nabız` : ''}` : ''}
      </p>
      {kaydet.error && <p className="error">Kaydedilemedi: {kaydet.error.message}. Yazdıkların bu telefonda duruyor. <button className="linkbtn" onClick={yaz}>Tekrar dene</button></p>}

      {g.exercises.map((x, i) => (
        <HareketKarti key={x.ad} acik={acik === x.ad} ac={() => setAcik(acik === x.ad ? null : x.ad)} x={x} once={gecenSefer(hepsi, g, x.ad)} degis={(y) => hareketDegis(i, y)} yerine={(ad) => yerineKoy(i, ad)} digerleri={alternatifler(x.ad).filter((ad) => !g.exercises.some((y) => y.ad === ad))} kaldir={() => {
          if (!doluSetler(x).length || confirm(`${x.ad} ve setleri silinsin mi?`)) degis(g.exercises.filter((_, j) => j !== i))
        }} />
      ))}

      {g.exercises.length === 0 && <Program hepsi={hepsi} ac={(x) => { degis(x); setEkle(false); setAcik(x[0].ad) }} />}

      {ekle
        ? <HareketSec hepsi={hepsi} secili={g.exercises.map((x) => x.ad)} kapat={g.exercises.length ? () => setEkle(false) : null} sec={(x) => { degis([...g.exercises, { ...x, setler: [bosSet()] }]); setEkle(false); setAcik(x.ad) }} />
        : <button className="genis-dugme" onClick={() => setEkle(true)}>+ Hareket ekle</button>}

      {g.exercises.length > 0 && <>
        <button className="cta genis-dugme" onClick={bitir}>Seansı kaydet</button>
        <p className="aciklama">Soluk sayılar yalnızca öneri; istediğini yaz. Set numarasına dokununca soluk sayılarla dolar. Boş bıraktığın set sayılmaz. Hepsi yazdıkça da kaydedilir.</p>
      </>}

      {g.exercises.length === 0 && <Oncekiler hepsi={hepsi} />}
    </div>
  )
}

// Geçmiş seanslar: yeniden eskiye, 10'ar 10'ar.
function Oncekiler({ hepsi }: { hepsi: GymSeans[] }) {
  const [n, setN] = useState(10)
  const l = hepsi.filter((g) => !bosMu(g))
  if (!l.length) return null
  return (
    <section className="card">
      <h2>Önceki seanslar</h2>
      {l.slice(0, n).map((g) => (
        <div key={g.id} className="gym-gecmis">
          <div className="kart-bas"><h3>{formatDate(g.date)}</h3><Link to={`/spor/gym?seans=${g.id}`}>Düzenle</Link></div>
          <GymOzet hareketler={g.exercises} />
        </div>
      ))}
      {l.length > n && <button className="genis-dugme" onClick={() => setN(n + 10)}>Daha fazla</button>}
    </section>
  )
}

// Programın sıradaki günü: önerilen kilolarla açılır. Gün değiştirilebilir.
function Program({ hepsi, ac }: { hepsi: GymSeans[]; ac: (x: Hareket[]) => void }) {
  const [gun, setGun] = useState(() => siradakiGun(hepsi))
  const plan = gunPlani(hepsi, gun)
  const NEDEN = { ilk: 'ilk kez, kilonu yaz', arttı: 'arttı', aynı: 'aynı kilo', düştü: '3 kez takıldı, biraz düştü', ara: 'aradan sonra hafif başla' }
  const agri = (useKneePain(todayStr()).data?.active.length ?? 0) > 0
  return (
    <section className="card">
      <div className="kart-bas"><h2>{PROGRAM.ad}</h2><button className="primary small" onClick={() => ac(gunHareketleri(hepsi, gun))}>{gun + 1}. günü aç</button></div>
      {agri && <p style={{ color: 'var(--warn)', margin: '0 0 .5rem' }}>Diz ağrısı notun açık: bacak hareketlerini atla ya da ağrısız kiloda kal, artırma.</p>}
      <details>
      <summary>{plan.map(({ x }) => x.ad).join(', ')}</summary>
      <div>
      <div className="sekmeler kucuk" role="group" aria-label="Program günü">
        {PROGRAM.gunler.map((_, i) => <button key={i} type="button" aria-pressed={gun === i} onClick={() => setGun(i)}>{i + 1}. gün</button>)}
      </div>
      <ul className="gym-son">
        {plan.map(({ x, oneri: k }) => {
          return <li key={x.ad}><span>{x.ad} <small className="muted">{x.set}×{x.tekrar}</small></span><span>{k.kg != null && `${EK_AGIRLIK.includes(x.ad) ? '+' : ''}${k.kg.toLocaleString('tr-TR')} kg `}<small className="muted">{NEDEN[k.neden]}</small></span></li>
        })}
      </ul>
      <p className="aciklama">Kilolar öneri: bütün setler tamamsa ve ortalama RPE 9'u geçmediyse 2,5 kg (deadlift 5 kg) artar. Açtıktan sonra hareketi değiştirebilir, set ekleyip atlayabilirsin. <a href={PROGRAM.url} target="_blank" rel="noreferrer">Programın sayfası</a></p>
      </div>
      </details>
    </section>
  )
}

const RPE_SEC = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

function HareketKarti({ x, acik, ac, once, degis, kaldir, yerine, digerleri }: { x: Hareket; acik: boolean; ac: () => void; once: ReturnType<typeof gecenSefer>; degis: (x: Hareket) => void; kaldir: () => void; yerine: (ad: string) => void; digerleri: string[] }) {
  const [sor, setSor] = useState<number | null>(null) // RPE'si sorulan set
  const [secenek, setSecenek] = useState(false)
  const eski = once ? doluSetler(once.hareket) : []
  const setDegis = (i: number, y: Partial<GymSet>) => degis({ ...x, setler: x.setler.map((s, j) => (j === i ? { ...s, ...y } : s)) })
  // Kutudaki soluk öneri: bu antrenmanda yazdığın bir önceki set, yoksa program, yoksa geçen sefer.
  const ipucu = (i: number): { kg: number | null; tekrar: number | null } => {
    const onceki = [...x.setler.slice(0, i)].reverse()
    const e = eski[Math.min(i, eski.length - 1)]
    return { kg: onceki.find((s) => s.kg != null)?.kg ?? x.hedefKg ?? e?.kg ?? null, tekrar: onceki.find((s) => s.tekrar)?.tekrar ?? x.hedef ?? e?.tekrar ?? null }
  }
  const sorulan = sor != null && x.setler[sor]?.tekrar ? sor : null
  return (
    <section className="card">
      <button className="gym-baslik" aria-expanded={acik} onClick={ac}><h2>{x.ad}</h2><span className="muted">{hareketOzeti(x) || `${x.setler.length} set`}</span></button>
      {acik && <>
      {once && <p className="muted" style={{ margin: '-.4rem 0 .6rem', fontSize: '.875rem' }}>Geçen sefer ({formatDate(once.date)}): {setYazisi(once.hareket)}</p>}
      <div className="setler">
        <span>Set</span><span>{EK_AGIRLIK.includes(x.ad) ? '+ kg' : 'kg'}</span><span>{x.sn ? 'saniye' : 'tekrar'}</span><span>RPE</span><span />
        {x.setler.map((s, i) => {
          const ip = ipucu(i)
          return [
            <button
              key={`n${i}`} className={'set-no' + (s.tekrar ? ' tamam' : '')} aria-pressed={Boolean(s.tekrar)} aria-label={`${i + 1}. set ${s.tekrar ? 'tamam, geri al' : 'tamamlandı'}`}
              onClick={() => { setDegis(i, s.tekrar ? { tekrar: null, rpe: null } : { kg: s.kg ?? ip.kg, tekrar: ip.tekrar }); setSor(s.tekrar || !ip.tekrar ? null : i) }}
            >{s.tekrar ? '✓' : i + 1}</button>,
            <SayiKutusu key={`k${i}`} ad={`${x.ad}, ${i + 1}. set, kilo`} v={s.kg} ip={ip.kg} ondalik degis={(kg) => setDegis(i, { kg })} />,
            <SayiKutusu key={`t${i}`} ad={`${x.ad}, ${i + 1}. set, ${x.sn ? 'saniye' : 'tekrar'}`} v={s.tekrar} ip={ip.tekrar} degis={(tekrar) => setDegis(i, { tekrar, ...(s.kg == null && tekrar && { kg: ip.kg }) })} bitti={() => { if (s.tekrar && s.rpe == null) setSor(i) }} />,
            <button key={`r${i}`} className="set-rpe" disabled={!s.tekrar} aria-label={`${i + 1}. set RPE: ${s.rpe == null ? 'yazılmadı' : rpeYaz(s.rpe)}`} onClick={() => setSor(sorulan === i ? null : i)}>{s.rpe == null ? '–' : rpeYaz(s.rpe)}</button>,
            <button key={`s${i}`} className="sessiz" aria-label={`${i + 1}. seti sil`} disabled={x.setler.length === 1} onClick={() => { setSor(null); degis({ ...x, setler: x.setler.filter((_, j) => j !== i) }) }}>×</button>,
            sorulan === i && (
              <div key={`q${i}`} className="rpe-sor">
                <p>{i + 1}. setin RPE'si <span className="muted">ne kadar zorladı?</span></p>
                <div className="chips">
                  {RPE_SEC.map((n) => <button key={n} type="button" className={s.rpe === n ? 'active' : ''} aria-pressed={s.rpe === n} onClick={() => { setDegis(i, { rpe: s.rpe === n ? null : n }); setSor(null) }}>{n}</button>)}
                </div>
                <p className="aciklama">10: bir tekrar daha çıkmazdı · 9: bir tane daha · 8: iki · 7: üç · 5 ve altı: çok kolay, ısınma sayılır</p>
                <button className="linkbtn soluk" onClick={() => setSor(null)}>Geç</button>
              </div>
            ),
          ]
        })}
      </div>
      <button className="genis-dugme" onClick={() => degis({ ...x, setler: [...x.setler, bosSet()] })}>+ Set</button>
      <p className="alt-eylem">
        <button className="linkbtn" aria-expanded={secenek} onClick={() => setSecenek(!secenek)}>Başka hareketle değiştir</button>
        <button className="linkbtn soluk" onClick={kaldir}>Kaldır</button>
      </p>
      {secenek && (
        <div>
          {doluSetler(x).length > 0 && <p className="muted" style={{ margin: '0 0 .5rem', fontSize: '.875rem' }}>Yaptığın setler kalır, seçtiğin hareket altına eklenir.</p>}
          <div className="chips">{digerleri.map((ad) => <button key={ad} type="button" onClick={() => { setSecenek(false); yerine(ad) }}>{ad}</button>)}</div>
          <p className="aciklama">{digerleri.length ? 'Listede yoksa' : 'Bunun için'} bunu kaldırıp aşağıdaki "Hareket ekle"den istediğini yazabilirsin.</p>
        </div>
      )}
      </>}
    </section>
  )
}

// Yazarken metin serbesttir ("62," gibi ara hâller silinmesin); geçerli sayı yukarı bildirilir.
function SayiKutusu({ ad, v, ip, ondalik, degis, bitti }: { ad: string; v: number | null; ip?: number | null; ondalik?: boolean; degis: (n: number | null) => void; bitti?: () => void }) {
  const [metin, setMetin] = useState(v == null ? '' : String(v).replace('.', ','))
  useEffect(() => { if (sayiOku(metin) !== v) setMetin(v == null ? '' : String(v).replace('.', ',')) }, [v])
  return (
    <input
      type="text" inputMode={ondalik ? 'decimal' : 'numeric'} autoComplete="off" aria-label={ad} value={metin} placeholder={ip == null ? '' : String(ip).replace('.', ',')}
      onFocus={(e) => e.target.select()} onBlur={bitti}
      onChange={(e) => {
        const t = e.target.value.replace(ondalik ? /[^\d.,]/g : /\D/g, '').slice(0, 6)
        setMetin(t)
        degis(sayiOku(t))
      }}
    />
  )
}

function HareketSec({ hepsi, secili, sec, kapat }: { hepsi: GymSeans[]; secili: string[]; sec: (x: Omit<Hareket, 'setler'>) => void; kapat: (() => void) | null }) {
  const [ara, setAra] = useState('')
  const kucuk = (t: string) => t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i')
  const uygun = (ad: string) => !secili.includes(ad) && kucuk(ad).includes(kucuk(ara.trim()))
  const sonlar = useMemo(() => {
    const m = new Map<string, Hareket>()
    const bas = addDays(todayStr(), -60)
    for (const g of hepsi) if (g.date >= bas) for (const x of g.exercises) if (!m.has(x.ad)) m.set(x.ad, x)
    return [...m.values()].slice(0, 10)
  }, [hepsi])
  const dugme = (x: Omit<Hareket, 'setler'>) => <button key={x.ad} type="button" onClick={() => sec({ ad: x.ad, ana: x.ana, yan: x.yan, ...(x.sn && { sn: true }) })}>{x.ad}</button>
  const yeniAd = ara.trim()
  const varMi = [...HAREKETLER, ...sonlar].some((x) => kucuk(x.ad) === kucuk(yeniAd))
  return (
    <section className="card">
      <div className="kart-bas"><h2>Hareket seç</h2>{kapat && <button className="linkbtn" onClick={kapat}>Vazgeç</button>}</div>
      <input type="search" placeholder="Hareket ara ya da yeni ad yaz" aria-label="Hareket ara" value={ara} onChange={(e) => setAra(e.target.value)} />
      {!ara && sonlar.some((x) => uygun(x.ad)) && <><h3>Son yaptıkların</h3><div className="chips">{sonlar.filter((x) => uygun(x.ad)).map(dugme)}</div></>}
      {Object.keys(GRUP_BOLGE).map((grup) => {
        const l = HAREKETLER.filter((x) => x.grup === grup && uygun(x.ad))
        return l.length > 0 && <div key={grup}><h3>{grup}</h3><div className="chips">{l.map(dugme)}</div></div>
      })}
      {yeniAd.length > 1 && !varMi && (
        <><h3>Yeni hareket: {yeniAd}</h3><p className="muted" style={{ margin: 0, fontSize: '.875rem' }}>Hangi grubu çalıştırıyor?</p>
          <div className="chips">{Object.entries(GRUP_BOLGE).map(([grup, b]) => <button key={grup} type="button" onClick={() => sec({ ad: yeniAd, ...b })}>{grup}</button>)}</div></>
      )}
    </section>
  )
}
