import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { SORULAR, cevir, puan, sabahMi, yanitli, type Checkin, type SoruKey, type Soreness } from '../checkin'
import { useSaveCheckin, useSonCheckins } from '../data/checkin'
import { DAY_KEY, useDayData } from '../data/day'
import { useOrnek } from '../data/local'
import { activeBlock } from '../data/plan'
import { useProfile } from '../data/profile'
import { WEIGHTS_KEY, useWeightWindow } from '../data/weights'
import { formatDate, formatKg, nextMeasureDate } from '../date'
import { parseNum } from '../format'
import { useSelectedDate } from '../selectedDate'

const GECILDI = 'sabah_gecildi' // "Bugün sorma" denen gün
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

type Bolumler = { sorular: boolean; tarti: boolean; olcu: boolean }
const OLCULER = [['waist_cm', 'Bel'], ['neck_cm', 'Boyun'], ['hip_cm', 'Kalça'], ['chest_cm', 'Göğüs'], ['arm_cm', 'Kol'], ['thigh_cm', 'Uyluk']] as const

// Uygulama sabah açılınca (ya da arka plandan dönünce) o gün eksik olanları sorar. Girilen bölüm bir daha gelmez.
// "Sonra" bu açılış için kapatır, "Bugün sorma" günü kapatır. Blok sürerken ve örnek verilerle gezerken gelmez.
export default function SabahKapisi() {
  const { today } = useSelectedDate()
  const ornek = useOrnek()
  const [kapali, setKapali] = useState('')
  const [saat, setSaat] = useState(() => new Date().getHours())
  useEffect(() => {
    const bak = () => { if (document.visibilityState === 'visible') setSaat(new Date().getHours()) }
    document.addEventListener('visibilitychange', bak)
    window.addEventListener('focus', bak)
    return () => {
      document.removeEventListener('visibilitychange', bak)
      window.removeEventListener('focus', bak)
    }
  }, [])

  if (ornek || kapali === today || !sabahMi(saat)) return null
  return <Eksikler key={today} today={today} onClose={() => setKapali(today)} />
}

function Eksikler({ today, onClose }: { today: string; onClose: () => void }) {
  const [gecildi] = useState(() => localStorage.getItem(GECILDI) === today)
  const [blokta] = useState(() => activeBlock() != null)
  const c = useSonCheckins(today)
  const w = useWeightWindow(today)
  const p = useProfile()
  const d = useDayData(today, today)
  const [acik, setAcik] = useState<Bolumler | null>(null) // açılınca sabitlenir: kayıt sırasında bölümler kaybolmasın

  if (gecildi || blokta) return null
  if (!acik && !c.isPending && !w.isPending && !p.isPending && !d.isPending) {
    // Yüklenemeyen bölüm sorulmaz. Çevrimdışı ayna son 3 günü tutar: son ölçüm görünmüyorsa gün bilinemez.
    const son = d.data?.lastMeasure ?? null
    const b = {
      sorular: !c.isError && !yanitli(c.data?.find((x) => x.date === today)),
      tarti: !w.isError && !w.data?.some((x) => x.date === today),
      olcu: Boolean(d.data?.measureLoaded) && !d.data?.hasMeasure && (son != null || navigator.onLine) && today >= nextMeasureDate(son, p.data?.measure_weekday ?? 1, today),
    }
    if (b.sorular || b.tarti || b.olcu) setAcik(b)
  }
  if (!acik) return null
  return <SabahEkrani today={today} bolumler={acik} checkin={c.data?.find((x) => x.date === today) ?? null} onClose={onClose} gunuKapat />
}

// Tam ekran form. Dinlenme kartından yanıtları düzeltmek için de açılır.
export function SabahEkrani({ today, bolumler, checkin, onClose, gunuKapat = false }: { today: string; bolumler: Bolumler; checkin: Checkin | null; onClose: () => void; gunuKapat?: boolean }) {
  const qc = useQueryClient()
  const save = useSaveCheckin()
  const wQ = useWeightWindow(today)
  const profile = useProfile().data
  const ref = useRef<HTMLDialogElement>(null)
  const [yanit, setYanit] = useState<Partial<Record<SoruKey, number>>>(() =>
    Object.fromEntries(SORULAR.flatMap((s) => { const v = checkin && puan(checkin, s.key); return v == null ? [] : [[s.key, v]] })))
  const [keskin, setKeskin] = useState(checkin?.sharp ?? false)
  const [kg, setKg] = useState('')
  const [olcu, setOlcu] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])

  const sonKilo = wQ.data?.filter((x) => x.date < today).at(-1)
  const anaOlcu = OLCULER.filter(([k]) => k === 'waist_cm' || k === 'neck_cm' || (k === 'hip_cm' && profile?.sex === 'kadin'))
  const digerOlcu = OLCULER.filter((o) => !anaOlcu.includes(o))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = SORULAR.filter((s) => yanit[s.key] != null).length
    const sorulacak = bolumler.sorular && (n > 0 || keskin)
    if (sorulacak && n < SORULAR.length) return setError(`Beş sorunun hepsini yanıtla: ${SORULAR.length - n} soru kaldı.`)
    const kilo = bolumler.tarti ? parseNum(kg) : null
    if (kilo != null && !(kilo > 20 && kilo < 400)) return setError('Kilo 20 ile 400 arasında olmalı.')
    const cm = bolumler.olcu ? OLCULER.map(([k]) => [k, parseNum(olcu[k] ?? '')] as const).filter(([, v]) => v != null) : []
    if (cm.some(([, v]) => !(v! >= 10 && v! <= 250))) return setError('Ölçüler 10 ile 250 cm arasında olmalı.')
    if (!sorulacak && kilo == null && !cm.length) return setError('Henüz bir şey girmedin.')

    setBusy(true)
    setError('')
    try {
      if (sorulacak) {
        const al = (k: SoruKey) => cevir(k, yanit[k]!)
        await save.mutateAsync({ date: today, sharp: keskin, sleep_quality: al('sleep_quality'), soreness: al('soreness') as Soreness, energy: al('energy'), stress: al('stress'), mood: al('mood') })
      }
      if (kilo != null) {
        const r = await supabase.from('weights').upsert({ date: today, kg: kilo }, { onConflict: 'user_id,date' })
        if (r.error) throw new Error(r.error.message)
        qc.invalidateQueries({ queryKey: WEIGHTS_KEY })
      }
      if (cm.length) {
        const r = await supabase.from('measurements').upsert({ date: today, ...Object.fromEntries(cm) }, { onConflict: 'user_id,date' })
        if (r.error) throw new Error(r.error.message)
        qc.invalidateQueries({ queryKey: DAY_KEY })
      }
      onClose()
    } catch (x) {
      setError('Kaydedilemedi: ' + msg(x))
      setBusy(false)
    }
  }

  function bugunSorma() {
    try { localStorage.setItem(GECILDI, today) } catch { /* depolama kapalı */ }
    onClose()
  }

  const olcuAlani = ([k, ad]: (typeof OLCULER)[number]) => (
    <label key={k}>{ad} (cm)
      <input inputMode="decimal" value={olcu[k] ?? ''} onChange={(e) => { const v = e.target.value; setOlcu((o) => ({ ...o, [k]: v })) }} />
    </label>
  )

  return (
    <dialog ref={ref} className="sabah" aria-labelledby="sabah-baslik" onCancel={(e) => { e.preventDefault(); if (!busy) onClose() }}>
      <form onSubmit={submit} noValidate>
        <p className="ust-etiket">{formatDate(today, true)}</p>
        <h1 id="sabah-baslik" tabIndex={-1} autoFocus>{gunuKapat ? 'Günaydın' : 'Sabah soruları'}</h1>

        {bolumler.sorular && (
          <section className="card">
            <p className="muted"><small>Her soruda 5 en iyisi. Tek bir günün puanı önemli değil; normalin haftalar içinde ortaya çıkar.</small></p>
            {SORULAR.map((s) => (
              <fieldset key={s.key} className="sabah-soru">
                <legend>{s.ad}</legend>
                <div className="sabah-puan">
                  {s.secenek.map((ad, i) => (
                    <button key={ad} type="button" aria-pressed={yanit[s.key] === i + 1} aria-label={`${i + 1}, ${ad}`} onClick={() => { setError(''); setYanit((y) => ({ ...y, [s.key]: i + 1 })) }}>{i + 1}</button>
                  ))}
                </div>
                <p className="sabah-uc" aria-hidden="true">
                  <span>{s.secenek[0]}</span>
                  {yanit[s.key] != null && yanit[s.key]! > 1 && yanit[s.key]! < 5 && <b>{s.secenek[yanit[s.key]! - 1]}</b>}
                  <span>{s.secenek[4]}</span>
                </p>
                {s.key === 'soreness' && (
                  <label className="sabah-keskin">
                    <input type="checkbox" checked={keskin} onChange={(e) => setKeskin(e.target.checked)} />
                    <span>Keskin ya da eklemde ağrı var<small className="alt">Kas ağrısından ayrıdır; işaretlersen koşu önerisi durur.</small></span>
                  </label>
                )}
              </fieldset>
            ))}
          </section>
        )}

        {bolumler.tarti && (
          <section className="card">
            <h2>Tartı</h2>
            <div className="inlinekg">
              <input inputMode="decimal" aria-label="Kilo (kg)" placeholder={sonKilo ? formatKg(sonKilo.kg) : '72,5'} value={kg} onChange={(e) => setKg(e.target.value)} />
              <span className="muted">kg</span>
            </div>
            <p className="aciklama">Tuvaletten sonra, aç karnına.{sonKilo && ` Son tartı: ${formatKg(sonKilo.kg)} kg, ${formatDate(sonKilo.date)}.`}</p>
          </section>
        )}

        {bolumler.olcu && (
          <section className="card">
            <h2>Ölçü günü</h2>
            <div className="row2">{anaOlcu.map(olcuAlani)}</div>
            <details>
              <summary>Diğer ölçüler</summary>
              <div className="row2">{digerOlcu.map(olcuAlani)}</div>
            </details>
            <p className="aciklama">Bel göbek hizasından, nefes verilmişken; boyun gırtlağın hemen altından.</p>
          </section>
        )}

        <div className="sabah-alt">
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>Kaydet</button>
          <p>
            <button type="button" className="sessiz" disabled={busy} onClick={onClose}>{gunuKapat ? 'Sonra' : 'Vazgeç'}</button>
            {gunuKapat && <button type="button" className="sessiz" disabled={busy} onClick={bugunSorma}>Bugün sorma</button>}
          </p>
        </div>
      </form>
    </dialog>
  )
}
