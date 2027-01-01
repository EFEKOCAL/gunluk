import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import FullCalendar, { useCalendarController, type EventApi } from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import timeGridPlugin from '@fullcalendar/react/timegrid'
import interactionPlugin from '@fullcalendar/react/interaction'
import classicTheme from '@fullcalendar/react/themes/classic'
import tr from '@fullcalendar/react/locales/tr'
import '@fullcalendar/react/skeleton.css'
import '@fullcalendar/react/themes/classic/theme.css'
import './takvim.css'
import Ikon from '../components/Ikon'
import { daysBetween, parseDate, toDateStr, todayStr } from '../date'
import { dersAdi } from '../dersler'
import { useCoursePlans } from '../data/coursePlans'
import { TURLER, useDeleteEtkinlik, useEtkinlikler, useSaveEtkinlik, useTumNotlar, type Etkinlik, type Tur } from '../data/takvim'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

// Takvimde görünen her şey: kendi etkinliği (düzenlenir), Gün sayfasındaki not ya da ders planındaki sınav günü (yalnızca gösterilir).
type Oge = { id: string; date: string; bas: string | null; bit: string | null; ad: string; tur: Tur | 'not'; soluk: boolean; alt: string; kayit?: Etkinlik }

const GORUNUMLER = { haftalar: 'Haftalar', saatli: 'Saatli', ay: 'Ay' } as const
type Gorunum = keyof typeof GORUNUMLER
const GORUNUM_KEY = 'gunluk.takvimGorunum'
const dar = matchMedia('(max-width: 639px)')
// Saatli görünüm telefonda üç gün gösterir; yedi sütun okunmuyor.
const fcAdi = (g: Gorunum) => (g === 'saatli' ? (dar.matches ? 'ucGun' : 'timeGridWeek') : g === 'ay' ? 'dayGridMonth' : 'haftalar')

// Dar sütunda tek harfe inmesin: Pzt ile Per, Cum ile Cmt karışıyor.
const gunBasligi = (i: { date: Date }) => i.date.toLocaleDateString('tr-TR', { weekday: 'short' })
const ilkSozcuk = (s: string) => s.toLocaleLowerCase('tr').split(' ')[0]
const saatStr = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const sirala = (a: Oge, b: Oge) => (a.date + (a.bas ?? '')).localeCompare(b.date + (b.bas ?? ''))
const gunAdi = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })
const kacGun = (n: number) => (n === 0 ? 'bugün' : n === 1 ? 'yarın' : `${n} gün`)

function Form({ ilk, yeni, kapat }: { ilk: Etkinlik; yeni: boolean; kapat: (tarih?: string) => void }) {
  const [e, setE] = useState(ilk)
  const [silOnay, setSilOnay] = useState(false)
  const [hata, setHata] = useState('')
  const kaydet = useSaveEtkinlik()
  const sil = useDeleteEtkinlik()
  const yaz = (p: Partial<Etkinlik>) => { setE((x) => ({ ...x, ...p })); setHata('') }
  const onError = (x: unknown) => setHata('Kaydedilemedi: ' + msg(x))

  function gonder(ev: FormEvent) {
    ev.preventDefault()
    const title = e.title.trim()
    if (!title) return setHata('Bir ad yaz.')
    if (!e.date) return setHata('Tarih seç.')
    if (e.end_time && !e.start_time) return setHata('Bitiş için önce başlangıç saati gir.')
    if (e.start_time && e.end_time && e.end_time <= e.start_time) return setHata('Bitiş, başlangıçtan sonra olmalı.')
    kaydet.mutate({ ...e, title, place: e.place?.trim() || null, note: e.note?.trim() || null }, { onSuccess: () => kapat(e.date), onError })
  }

  return (
    <form className="form" onSubmit={gonder}>
      <label>Ad<input value={e.title} maxLength={200} autoFocus={yeni} onChange={(x) => yaz({ title: x.target.value })} /></label>
      <label>Tarih<input type="date" value={e.date} onChange={(x) => yaz({ date: x.target.value })} /></label>
      <div className="row2">
        <label>Başlangıç<input type="time" value={e.start_time ?? ''} onChange={(x) => yaz({ start_time: x.target.value || null })} /></label>
        <label>Bitiş<input type="time" value={e.end_time ?? ''} onChange={(x) => yaz({ end_time: x.target.value || null })} /></label>
      </div>
      <p className="aciklama">Saat yazmazsan bütün gün sayılır.</p>
      <label>Yer<input value={e.place ?? ''} maxLength={200} onChange={(x) => yaz({ place: x.target.value })} /></label>
      <label>Not<textarea rows={2} value={e.note ?? ''} maxLength={2000} onChange={(x) => yaz({ note: x.target.value })} /></label>
      <label className="radio"><input type="checkbox" checked={e.off} onChange={(x) => yaz({ off: x.target.checked })} />Girmeyeceğim ya da iptal (soluk görünsün)</label>
      {hata && <p className="error" role="alert">{hata}</p>}
      <button className="primary" disabled={kaydet.isPending}>Kaydet</button>
      <div className="alt-eylem">
        <button type="button" className="linkbtn" onClick={() => kapat()}>Vazgeç</button>
        {!yeni && (
          <button type="button" className="linkbtn danger" disabled={sil.isPending} onClick={() => (silOnay ? sil.mutate(e.id, { onSuccess: () => kapat(), onError }) : setSilOnay(true))}>
            {silOnay ? 'Silmek için yeniden dokun' : 'Sil'}
          </button>
        )}
      </div>
    </form>
  )
}

export default function Takvim() {
  const [bugun, setBugun] = useState(todayStr)
  const [secili, setSecili] = useState(bugun)
  const [form, setForm] = useState<{ kayit: Etkinlik; yeni: boolean } | null>(null)
  const [hata, setHata] = useState('')
  const [gorunum, setGorunum] = useState<Gorunum>(() => {
    try { const v = localStorage.getItem(GORUNUM_KEY); if (v && v in GORUNUMLER) return v as Gorunum } catch { /* depolama kapalı */ }
    return 'haftalar'
  })
  const controller = useCalendarController()
  const yan = useRef<HTMLDivElement>(null)
  const etkQ = useEtkinlikler()
  const notQ = useTumNotlar()
  const planQ = useCoursePlans()
  const kaydet = useSaveEtkinlik()
  const tabloYok = etkQ.data?.tabloYok ?? false

  // Gece yarısını geçen açık sayfa yeni güne geçsin.
  useEffect(() => {
    const bak = () => setBugun(todayStr())
    document.addEventListener('visibilitychange', bak)
    const id = window.setInterval(bak, 60_000)
    return () => { document.removeEventListener('visibilitychange', bak); window.clearInterval(id) }
  }, [])

  const ogeler = useMemo(() => {
    const liste: Oge[] = (etkQ.data?.liste ?? []).map((e) => ({
      id: e.id, date: e.date, bas: e.start_time, bit: e.end_time, ad: e.title, tur: e.kind, soluk: e.off, alt: [e.kind !== 'kisisel' && TURLER[e.kind], e.place].filter(Boolean).join(' · '), kayit: e,
    }))
    // Ders planındaki sınav günü, aynı sınav takvime saatiyle yazıldıysa ikinci kez gösterilmez.
    const yazili = new Set(liste.filter((o) => o.tur === 'sinav').map((o) => o.date + ilkSozcuk(o.ad)))
    for (const p of planQ.data?.values() ?? []) {
      const ad = dersAdi(p.course_key) ?? p.course_key
      if (p.exam_date && !yazili.has(p.exam_date + ilkSozcuk(ad))) liste.push({ id: 'plan:' + p.course_key, date: p.exam_date, bas: null, bit: null, ad, tur: 'sinav', soluk: false, alt: 'Sınav · ders planından' })
    }
    for (const n of notQ.data ?? []) liste.push({ id: 'not:' + n.id, date: n.date, bas: null, bit: null, ad: n.text, tur: 'not', soluk: Boolean(n.done_at), alt: n.done_at ? 'Not · yapıldı' : 'Not' })
    return liste.sort(sirala)
  }, [etkQ.data, planQ.data, notQ.data])

  const olaylar = useMemo(() => ogeler.map((o) => ({
    id: o.id, title: o.ad, allDay: !o.bas, editable: Boolean(o.kayit),
    start: o.bas ? `${o.date}T${o.bas}` : o.date,
    end: o.bas && o.bit ? `${o.date}T${o.bit}` : undefined,
    extendedProps: { oge: o },
  })), [ogeler])

  const gununkiler = ogeler.filter((o) => o.date === secili)
  const siradakiler = ogeler.filter((o) => o.date >= bugun && !o.soluk && o.tur !== 'not').slice(0, 5)

  function yanaIn() {
    // Dar ekranda gün kutusu takvimin altındadır; dokununca görünür olsun. Genişte yandadır, sayfa kaymasın (takvim.css ile aynı eşik).
    if (matchMedia('(min-width: 1000px)').matches) return
    requestAnimationFrame(() => yan.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
  }
  function gunSec(d: string) { setSecili(d); setForm(null); yanaIn() }
  function ac(o: Oge) {
    setSecili(o.date)
    setForm(o.kayit ? { kayit: o.kayit, yeni: false } : null)
    yanaIn()
  }
  function ekle(date: string, start_time: string | null = null) {
    setSecili(date)
    setForm({ yeni: true, kayit: { id: crypto.randomUUID(), date, start_time, end_time: null, title: '', kind: 'kisisel', place: null, note: null, off: false } })
    yanaIn()
  }
  function gorunumSec(g: Gorunum) {
    setGorunum(g)
    controller.changeView(fcAdi(g))
    if (g === 'saatli') controller.gotoDate(secili)
    try { localStorage.setItem(GORUNUM_KEY, g) } catch { /* depolama kapalı */ }
  }

  // Sürükleyip bırakma ve saatli görünümde uzatma. Kaydedilemezse eski yerine döner.
  function tasindi(event: EventApi, geriAl: () => void) {
    const kayit = (event.extendedProps.oge as Oge).kayit
    if (!kayit || !event.start) return geriAl()
    const date = toDateStr(event.start)
    const start_time = event.allDay ? null : saatStr(event.start)
    // Bitişi ertesi güne taşan etkinlik bitişsiz kalır: bir etkinlik tek gündür.
    const end_time = start_time && event.end && toDateStr(event.end) === date ? saatStr(event.end) : null
    setHata('')
    setForm(null)
    setSecili(date)
    kaydet.mutate({ ...kayit, date, start_time, end_time }, { onError: (x) => { geriAl(); setHata('Taşınamadı: ' + msg(x)) } })
  }

  const yuklemeHatasi = etkQ.error ?? notQ.error ?? planQ.error

  return (
    <div className="genis takvim">
      <div className="takvim-bas">
        <div className="takvim-gez">
          <button type="button" className="sessiz" aria-label="Önceki" onClick={() => controller.prev()}><Ikon ad="geri" /></button>
          <h2 aria-live="polite">{controller.view?.title ?? '…'}</h2>
          <button type="button" className="sessiz" aria-label="Sonraki" onClick={() => controller.next()}><Ikon ad="ileri" /></button>
          <button type="button" className="small" onClick={() => { controller.today(); setSecili(bugun); setForm(null) }}>Bugün</button>
        </div>
        <div className="ranges" role="group" aria-label="Görünüm">
          {(Object.keys(GORUNUMLER) as Gorunum[]).map((g) => (
            <button key={g} type="button" className={gorunum === g ? 'active' : undefined} aria-pressed={gorunum === g} onClick={() => gorunumSec(g)}>{GORUNUMLER[g]}</button>
          ))}
        </div>
      </div>
      {(hata || yuklemeHatasi) && <p className="error" role="alert">{hata || msg(yuklemeHatasi)}</p>}
      {tabloYok && <p className="muted">Etkinlik kaydı henüz açık değil: takvim tablosu veritabanına eklenmemiş. Notların ve ders planındaki sınavların görünüyor.</p>}

      <div className="takvim-duzen">
        <FullCalendar
          controller={controller}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, classicTheme]}
          scopeClass="takvim-fc"
          locale={tr}
          firstDay={1}
          initialView={fcAdi(gorunum)}
          headerToolbar={false}
          height={gorunum === 'saatli' ? (dar.matches ? 560 : 680) : 'auto'}
          views={{
            haftalar: { type: 'dayGrid', duration: { weeks: 4 }, dateIncrement: { weeks: 1 }, dayHeaderContent: gunBasligi },
            dayGridMonth: { dayHeaderContent: gunBasligi, fixedWeekCount: false },
            ucGun: { type: 'timeGrid', duration: { days: 3 } },
          }}
          events={olaylar}
          monthStartFormat={{ month: 'short', day: 'numeric' }}
          eventDisplay="block"
          eventOrder="start,title"
          dayMaxEvents={false}
          nowIndicator
          scrollTime="08:00"
          defaultTimedEventDuration="01:00"
          forceEventDuration={false}
          longPressDelay={350}
          eventDurationEditable
          dayCellClass={(i) => (toDateStr(i.date) === secili ? 'gun-secili' : '')}
          eventClass={(i) => {
            const o = i.event.extendedProps.oge as Oge | undefined
            return o ? `olay tur-${o.tur}${o.soluk ? ' soluk' : ''}${o.date < bugun ? ' gecti' : ''}` : ''
          }}
          eventContent={(i) => {
            const o = i.event.extendedProps.oge as Oge | undefined
            return <span className="olay-ic">{!i.event.allDay && i.event.start && <b>{saatStr(i.event.start)}</b>}<span>{o?.ad ?? i.event.title}</span></span>
          }}
          dateClick={(i) => {
            if (!i.allDay && !tabloYok) ekle(toDateStr(i.date), saatStr(i.date))
            else gunSec(i.dateStr.slice(0, 10))
          }}
          eventClick={(i) => { i.jsEvent.preventDefault(); ac(i.event.extendedProps.oge as Oge) }}
          eventDrop={(i) => tasindi(i.event, i.revert)}
          eventResize={(i) => tasindi(i.event, i.revert)}
        />

        <div className="takvim-yan" ref={yan}>
          <section className="card">
            {form ? (
              <>
                <h2>{form.yeni ? 'Yeni etkinlik' : 'Etkinliği düzenle'}</h2>
                <Form key={form.kayit.id} ilk={form.kayit} yeni={form.yeni} kapat={(d) => { setForm(null); if (d) setSecili(d) }} />
              </>
            ) : (
              <>
                <h2>{gunAdi(secili)}</h2>
                {gununkiler.length === 0 ? <p className="muted">Bu gün boş.</p> : <Liste ogeler={gununkiler} ac={ac} />}
                {!tabloYok && <button type="button" className="primary takvim-ekle" onClick={() => ekle(secili)}>Etkinlik ekle</button>}
              </>
            )}
          </section>
          {siradakiler.length > 0 && (
            <section className="card">
              <h2>Sıradakiler</h2>
              <Liste ogeler={siradakiler} ac={(o) => { controller.gotoDate(o.date); ac(o) }} bugun={bugun} />
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

// bugun verilirse sağda kaç gün kaldığı, verilmezse saat aralığı yazar.
function Liste({ ogeler, ac, bugun }: { ogeler: Oge[]; ac: (o: Oge) => void; bugun?: string }) {
  return (
    <ul className="list takvim-liste">
      {ogeler.map((o) => {
        const saat = o.bas ? o.bas + (o.bit ? `–${o.bit}` : '') : ''
        const ic = (
          <>
            <i className={`tur-${o.tur}`} aria-hidden="true" />
            <span className={o.soluk ? 'soluk' : undefined}>{o.ad}<small className="alt">{bugun ? [parseDate(o.date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' }), saat].filter(Boolean).join(' · ') : o.alt}</small></span>
            <small className="muted sag">{bugun ? kacGun(daysBetween(bugun, o.date)) : saat}</small>
          </>
        )
        return <li key={o.id}>{o.kayit || bugun ? <button type="button" className="linkrow" onClick={() => ac(o)}>{ic}</button> : <div className="linkrow">{ic}</div>}</li>
      })}
    </ul>
  )
}
