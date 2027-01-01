import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { addDays, parseDate, todayStr, weekStart } from '../../date'
import { fmtMin } from '../../format'
import { focusCourses, studyGoal, useAllSessions } from '../../data/plan'
import { useCoursePlans } from '../../data/coursePlans'
import { courseRows, studyTotals } from '../../plan'
import { courseKey } from '../../studyMemory'
import { courseName, isBlock, localDate, netOf } from '../../study'
import HaftaKarti from './HaftaKarti'

const SON = 10 // listelenen son blok sayısı
const kisa = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
const gunAdi = (d: string, today: string) =>
  d === today ? 'bugün' : d === addDays(today, -1) ? 'dün' : parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'short' })

// Blok ekranının yanındaki (telefonda ve mini pencerede ikinci sekmesindeki) geçmiş: sınava kalan gün, süreler, son bloklar.
export default function BlokGecmisi() {
  const today = todayStr()
  const qc = useQueryClient()
  const q = useAllSessions()
  const plansQ = useCoursePlans()

  // Odak iframe'i biten bloğu kaydedince ('sent': veritabanına gitti, 'v1': cihaz kaydı) burası da yenilensin.
  useEffect(() => {
    let t = 0
    const yaz = (e: StorageEvent) => {
      if (!e.key?.startsWith('kendinegel.')) return
      clearTimeout(t)
      t = window.setTimeout(() => qc.invalidateQueries({ queryKey: ['study_sessions'] }), 500)
    }
    window.addEventListener('storage', yaz)
    return () => { window.removeEventListener('storage', yaz); clearTimeout(t) }
  }, [qc])

  const error = q.error ?? plansQ.error
  if (!q.data) return error ? <p className="error" role="alert">{error.message}</p> : <p className="muted">Yükleniyor…</p>

  const bloklar = q.data.filter(isBlock)
  const totals = studyTotals(bloklar)
  const topla = (from: string) => [...totals].reduce((t, [d, m]) => (d >= from && d <= today ? t + m : t), 0)
  const ws = weekStart(today)
  const hafta = new Map<string, number>()
  for (const b of bloklar) if (localDate(b.started_at) >= ws) hafta.set(courseKey(b), (hafta.get(courseKey(b)) ?? 0) + netOf(b))
  const rows = courseRows(bloklar, new Map([...(plansQ.data ?? [])].map(([k, v]) => [k, v.exam_date])), focusCourses(), today)
  const gecti = (c: (typeof rows)[number]) => c.daysLeft != null && c.daysLeft < 0
  const dersler = [...rows.filter((c) => !gecti(c)), ...rows.filter(gecti)] // sınavı geçenler sona

  return (
    <>
      {error && <p className="error" role="alert">{error.message}</p>}
      {dersler.length > 0 && (
        <section className="card">
          <div className="kart-bas"><h2>Dersler</h2>{dersler.some((c) => c.exam) && <span className="muted">Sınava kalan</span>}</div>
          <ul className="list">
            {dersler.map((c) => (
              <li key={c.key}>
                <span>{c.name}<small className="alt">bu hafta {fmtMin(hafta.get(c.key) ?? 0)} · toplam {fmtMin(c.netMin)}</small></span>
                {c.exam && (
                  <span className="sag">
                    <span className="deger">{gecti(c) ? 'geçti' : c.daysLeft === 0 ? 'bugün' : `${c.daysLeft} gün`}</span>
                    <small className="alt">{kisa(c.exam)}</small>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="card">
        <h2>Ne kadar çalıştın</h2>
        <dl className="stats">
          <div><dt>Bugün</dt><dd>{fmtMin(totals.get(today) ?? 0)}</dd><small className="muted">hedef {fmtMin(studyGoal())}</small></div>
          <div><dt>Son 7 gün</dt><dd>{fmtMin(topla(addDays(today, -6)))}</dd></div>
          <div><dt>Son 30 gün</dt><dd>{fmtMin(topla(addDays(today, -29)))}</dd></div>
          <div><dt>Toplam</dt><dd>{fmtMin(topla(''))}</dd></div>
        </dl>
      </section>
      <HaftaKarti sessions={bloklar} today={today} />
      <section className="card">
        <div className="kart-bas"><h2>Son bloklar</h2><Link to="/calisma/odak?ekran=gecmis">Bütün geçmiş</Link></div>
        {bloklar.length === 0 ? <p className="muted">İlk bloğunu bitirince süren burada görünür.</p> : (
          <ul className="list">
            {bloklar.slice(-SON).reverse().map((b) => (
              <li key={b.id}>
                <span>{courseName(b)}<small className="alt">{[gunAdi(localDate(b.started_at), today), new Date(b.started_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }), b.task !== courseName(b) && b.task].filter(Boolean).join(' · ')}</small></span>
                <span className="deger">{fmtMin(netOf(b))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
