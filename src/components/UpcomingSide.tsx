import { addDays, parseDate } from '../date'
import { useSelectedDate } from '../selectedDate'
import { useDeleteReminder, useUpcomingReminders } from '../data/habits'

const WD = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']

// Geniş ekranda sağ sütunda duran, sakin "Yaklaşan" kutusu (önümüzdeki 7 gün). Not yoksa görünmez.
export default function UpcomingSide() {
  const { date, today } = useSelectedDate()
  const q = useUpcomingReminders(today, date === today)
  const del = useDeleteReminder()
  const rows = date === today ? q.data ?? [] : []
  if (rows.length === 0) return null
  const tomorrow = addDays(today, 1)
  const label = (d: string) => {
    if (d === tomorrow) return 'Yarın'
    const p = parseDate(d)
    return `${WD[p.getDay()]} ${p.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}`
  }
  const days = [...new Set(rows.map((r) => r.date))]
  return (
    <aside className="card upcoming-side" aria-label="Yaklaşan notlar">
      <h2>Yaklaşan</h2>
      {days.map((d) => (
        <div key={d}>
          <span className="k">{label(d)}</span>
          {rows.filter((r) => r.date === d).map((r) => (
            <p key={r.id}>
              <span>{r.text}</span>
              <button type="button" className="link-del" aria-label={`Sil: ${r.text}`} disabled={del.isPending} onClick={() => del.mutate(r.id)}>×</button>
            </p>
          ))}
        </div>
      ))}
    </aside>
  )
}
