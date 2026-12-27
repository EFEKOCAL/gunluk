import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, formatDate, todayStr, weekStart } from '../../date'
import { fmtMin } from '../../format'
import { activeBlock, focusCourses, studyGoal, useAllSessions } from '../../data/plan'
import { studyTotals } from '../../plan'
import { courseName, isBlock, localDate, netOf } from '../../study'
import Progress from '../../Progress'
import HaftaKarti from './HaftaKarti'

const SURE = [15, 25, 45, 60, 'sw'] as const // sw: kronometre, sen durdurana kadar sayar

// Misafirin Çalışma sayfası: ders seç, blok başlat, geçmişte ne kadar çalıştığını gör.
export default function MisafirCalisma() {
  const today = todayStr()
  const q = useAllSessions()
  const bloklar = (q.data ?? []).filter(isBlock)
  const dersler = focusCourses()
  const [ders, setDers] = useState('')
  const [dk, setDk] = useState<(typeof SURE)[number]>(25)
  const [uyar, setUyar] = useState(false)
  const suren = activeBlock()
  const totals = studyTotals(bloklar)
  const bugun = totals.get(today) ?? 0
  const topla = (from: string) => [...totals].reduce((t, [d, m]) => (d >= from && d <= today ? t + m : t), 0)
  const ws = weekStart(today)
  const dersSure = new Map<string, { hafta: number; toplam: number }>()
  for (const b of bloklar) {
    const e = dersSure.get(courseName(b)) ?? { hafta: 0, toplam: 0 }
    dersSure.set(courseName(b), { hafta: e.hafta + (localDate(b.started_at) >= ws ? netOf(b) : 0), toplam: e.toplam + netOf(b) })
  }

  return (
    <div className="genis">
      {q.error && <p className="error" role="alert">{q.error.message}</p>}
      <div className="sutunlar iki">
        <div>
          <section className="card one-cikan">
            <p className="ust-etiket">{suren != null ? 'Blok sürüyor' : 'Yeni blok'}</p>
            {suren != null ? (
              <><h1>{suren || 'Odak bloğu'}</h1><Link to="/calisma/odak?ekran=odak" className="cta">Bloğa dön</Link></>
            ) : (
              <>
                <h1>Hangi dersi çalışacaksın?</h1>
                {dersler.length > 0 ? (
                  <>
                    <div className="chips" role="group" aria-label="Ders">
                      {dersler.map((d) => <button key={d} type="button" className={d === ders ? 'active' : ''} aria-pressed={d === ders} onClick={() => { setDers(d === ders ? '' : d); setUyar(false) }}>{d}</button>)}
                    </div>
                    {uyar && <p className="error" role="alert" style={{ margin: '.5rem 0 0' }}>Önce bir ders seç.</p>}
                    <p className="aciklama" style={{ margin: '.75rem 0 .4rem' }}>Süre</p>
                    <div className="chips" role="group" aria-label="Süre">
                      {SURE.map((m) => <button key={m} type="button" className={m === dk ? 'active' : ''} aria-pressed={m === dk} onClick={() => setDk(m)}>{m === 'sw' ? 'Kronometre' : `${m} dk`}</button>)}
                    </div>
                    <Link to={`/calisma/odak?${new URLSearchParams({ dk: String(dk), ...(ders && { ders }) })}`} className="cta" style={{ marginTop: '1rem' }} onClick={(e) => { if (!ders) { e.preventDefault(); setUyar(true) } }}>{dk === 'sw' ? 'Kronometre başlat' : `${dk} dakikalık blok başlat`}</Link>
                    <p className="alt-eylem"><Link to="/calisma/odak?ekran=blok">Ders ekle ya da düzenle</Link></p>
                  </>
                ) : (
                  <>
                    <p className="muted">Önce derslerini ekle; blok başlatırken listeden seçersin.</p>
                    <Link to="/calisma/odak?ekran=blok" className="cta">Ders ekle</Link>
                  </>
                )}
              </>
            )}
            <div className="olcu-satir">
              <span>Bugün</span>
              <span><b>{Math.round(bugun)}</b> / {studyGoal()} dk</span>
              <Progress thin kind="floor" value={bugun} target={studyGoal()} label="Bugünün ders hedefi" />
            </div>
          </section>
          <HaftaKarti sessions={bloklar} today={today} />
        </div>
        <div>
          <section className="card">
            <div className="kart-bas"><h2>Ne kadar çalıştın</h2><Link to="/calisma/odak?ekran=gecmis">Bütün geçmiş</Link></div>
            {q.isPending ? <p className="muted">Yükleniyor…</p> : bloklar.length === 0 ? <p className="muted">İlk bloğunu bitirince süren burada görünür.</p> : (
              <>
                <dl className="stats">
                  <div><dt>Son 7 gün</dt><dd>{fmtMin(topla(addDays(today, -6)))}</dd></div>
                  <div><dt>Son 30 gün</dt><dd>{fmtMin(topla(addDays(today, -29)))}</dd></div>
                  <div><dt>Toplam</dt><dd>{fmtMin(topla(''))}</dd></div>
                </dl>
                <ul className="list">
                  {[...dersSure].sort((a, b) => b[1].toplam - a[1].toplam).slice(0, 8).map(([ad, s]) => (
                    <li key={ad}><span>{ad}<small className="alt">bu hafta {fmtMin(s.hafta)}</small></span><span className="deger">{fmtMin(s.toplam)}</span></li>
                  ))}
                </ul>
              </>
            )}
          </section>
          {bloklar.length > 0 && (
            <section className="card">
              <h2>Son bloklar</h2>
              <ul className="list">
                {bloklar.slice(-6).reverse().map((b) => (
                  <li key={b.id}><span>{courseName(b)}<small className="alt">{[formatDate(localDate(b.started_at)), b.task !== courseName(b) && b.task].filter(Boolean).join(' · ')}</small></span><span className="deger">{fmtMin(netOf(b))}</span></li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
