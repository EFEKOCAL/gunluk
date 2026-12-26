import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { addDays, parseDate, todayStr } from '../date'
import { fmt, fmtMin } from '../format'
import { fiberTotals } from '../nutrition'
import { studyTotals } from '../plan'
import { sleepMinutes } from '../sleep'
import { activityDate } from '../strava'
import { useSelectedDate } from '../selectedDate'
import { useAllActivities, useAllSessions, studyGoal } from '../data/plan'
import { useSleepRange } from '../data/sleep'
import { useWeekRows } from '../data/week'

type Hucre = { v: string | null; tuttu?: boolean }
type Gun = { date: string; hucreler: Hucre[]; not?: string }

const yediGun = (date: string) => Array.from({ length: 7 }, (_, i) => addDays(date, -i))
const gunAdi = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric' })

// Yalnızca geniş ekranda: seçili gün ve önceki altı gün, ölçüler aynı satırda. Güne tıklayınca o gün açılır.
function Tablo({ baslik, alt, kolonlar, gunler, ozet, sag }: { baslik: string; alt: string; kolonlar: string[]; gunler: Gun[]; ozet?: (string | null)[]; sag?: ReactNode }) {
  const { date, setDate } = useSelectedDate()
  return (
    <section className="card yedi-gun">
      <div className="kart-bas"><h2>{baslik}</h2>{sag}</div>
      <table>
        <thead><tr><th scope="col">Gün</th>{kolonlar.map((k) => <th key={k} scope="col">{k}</th>)}</tr></thead>
        <tbody>
          {gunler.map((g) => (
            <tr key={g.date} className={g.date === date ? 'secili' : undefined}>
              <th scope="row">
                <button type="button" aria-current={g.date === date ? 'date' : undefined} onClick={() => setDate(g.date)}>{gunAdi(g.date)}</button>
                {g.not && <small className="muted"> {g.not}</small>}
              </th>
              {g.hucreler.map((h, i) => <td key={kolonlar[i]} className={h.v == null ? 'bos' : h.tuttu ? 'tuttu' : undefined}>{h.v ?? '–'}</td>)}
            </tr>
          ))}
        </tbody>
        {ozet && <tfoot><tr><th scope="row">Ortalama</th>{ozet.map((o, i) => <td key={kolonlar[i]}>{o ?? '–'}</td>)}</tr></tfoot>}
      </table>
      <p className="aciklama">{alt}</p>
    </section>
  )
}

// Gün: uyku, ders, spor ve yemek aynı günün satırında (aralarındaki ilişki görülsün).
export function YediGunOzeti({ intake, kcalToday }: { intake: { date: string; kcal: number }[]; kcalToday: number }) {
  const { date } = useSelectedDate()
  const sag = <Link to="/hafta">Haftalık özet</Link>
  const uykuQ = useSleepRange(addDays(date, -14), date) // SleepCard ile aynı sorgu
  const dersQ = useAllSessions()
  const sporQ = useAllActivities()
  const ders = studyTotals(dersQ.data ?? [])
  const hedef = studyGoal()
  if (uykuQ.isError || dersQ.isError || sporQ.isError) return <section className="card"><h2>Son 7 gün</h2><p className="error">Son günler yüklenemedi.</p>{sag}</section>
  if (uykuQ.isPending || dersQ.isPending || sporQ.isPending) return <section className="card"><h2>Son 7 gün</h2><p className="muted">Yükleniyor…</p>{sag}</section>
  const gunler = yediGun(date).map((d): Gun => {
    const u = uykuQ.data.find((x) => x.date === d)
    const dk = ders.get(d) ?? 0
    const sn = sporQ.data.filter((a) => activityDate(a) === d).reduce((s, a) => s + (a.moving_time_s ?? 0), 0)
    const kcal = d === date ? kcalToday : intake.find((x) => x.date === d)?.kcal ?? 0
    return {
      date: d,
      hucreler: [
        { v: u ? fmtMin(sleepMinutes(u.bed_time, u.wake_time)) : null },
        { v: dk > 0 ? fmtMin(dk) : null, tuttu: dk >= hedef },
        { v: sn > 0 ? fmtMin(sn / 60) : null },
        { v: kcal > 0 ? fmt(kcal, 0) : null },
      ],
    }
  })
  return <Tablo baslik="Son 7 gün" kolonlar={['Uyku', 'Ders', 'Spor', 'kcal']} gunler={gunler} alt="Yeşil: ders hedefi tuttu. Güne tıklayınca o gün açılır." sag={sag} />
}

// Yemek: diyetisyenin baktığı birim tek öğün değil hafta. Seçili günün toplamı sayfadan gelir (yeni eklenen kalem hemen görünsün).
export function YediGunYemek({ secili, eksik, proteinT, fiberT }: { secili: { kcal: number; protein: number; fiber: number }; eksik: Set<string>; proteinT: number | null; fiberT: number }) {
  const { date } = useSelectedDate()
  const q = useWeekRows(addDays(date, -6), date)
  if (q.isError || q.isPending) return <section className="card"><h2>Son 7 gün</h2><p className={q.isError ? 'error' : 'muted'}>{q.isError ? 'Son günler yüklenemedi.' : 'Yükleniyor…'}</p></section>
  const veri = yediGun(date).map((d) => {
    if (d === date) return { date: d, ...secili }
    const r = q.data.meals.filter((m) => m.date === d)
    return { date: d, kcal: r.reduce((s, m) => s + m.kcal, 0), protein: r.reduce((s, m) => s + m.protein, 0), fiber: fiberTotals(r).total }
  })
  const tam = veri.filter((g) => g.kcal > 0 && !eksik.has(g.date) && g.date !== todayStr())
  const ort = (k: 'kcal' | 'protein' | 'fiber') => (tam.length ? fmt(tam.reduce((s, g) => s + g[k], 0) / tam.length, 0) : null)
  const gunler = veri.map((g): Gun => {
    const var_ = g.kcal > 0
    return {
      date: g.date,
      not: eksik.has(g.date) ? 'eksik' : undefined,
      hucreler: [
        { v: var_ ? fmt(g.kcal, 0) : null },
        { v: var_ ? fmt(g.protein, 0) : null, tuttu: proteinT != null && g.protein >= proteinT },
        { v: var_ ? fmt(g.fiber, 0) : null, tuttu: g.fiber >= fiberT },
      ],
    }
  })
  return <Tablo baslik="Son 7 gün" kolonlar={['kcal', 'Protein g', 'Lif g']} gunler={gunler} ozet={[ort('kcal'), ort('protein'), ort('fiber')]} alt="Yeşil: hedef tuttu. Ortalamaya bugün, eksik işaretli ve boş günler girmez. Güne tıklayınca o gün açılır." />
}
