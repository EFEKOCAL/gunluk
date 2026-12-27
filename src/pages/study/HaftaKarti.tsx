import { addDays, parseDate, weekStart } from '../../date'
import { fmtMin, fmtNum } from '../../format'
import { studyTotals } from '../../plan'
import type { Session } from '../../study'

const GUN = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz']

// Bu haftanın günlük net çalışması (çubuklar).
export default function HaftaKarti({ sessions, today }: { sessions: Session[]; today: string }) {
  const totals = studyTotals(sessions)
  const ws = weekStart(today)
  const hafta = GUN.map((ad, i) => ({ ad, date: addDays(ws, i), min: totals.get(addDays(ws, i)) ?? 0 }))
  const enCok = Math.max(60, ...hafta.map((g) => g.min))
  return (
    <section className="card">
      <div className="kart-bas"><h2>Bu hafta</h2><span className="deger">{fmtMin(hafta.reduce((t, g) => t + g.min, 0))}</span></div>
      <ol className="hafta-cubuk">
        {hafta.map((g) => (
          <li key={g.date} className={g.date === today ? 'bugun' : undefined} aria-label={`${parseDate(g.date).toLocaleDateString('tr-TR', { weekday: 'long' })}: ${fmtMin(g.min)}`}>
            <small>{g.min > 0 ? fmtNum(Math.round(g.min)) : ''}</small>
            <i style={{ height: Math.round((g.min / enCok) * 84) }} />
            <span>{g.ad}</span>
          </li>
        ))}
      </ol>
      <p className="aciklama">Günlük net çalışma (dk): dağıldığın süre çıkarılmış hâli</p>
    </section>
  )
}
