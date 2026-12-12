import { addDays, parseDate } from '../date'
import { useSelectedDate } from '../selectedDate'

const short = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })

function label(date: string, today: string): string {
  if (date === today) return `Bugün · ${short(date)}`
  if (date === addDays(today, -1)) return `Dün · ${short(date)}`
  const sameYear = parseDate(date).getFullYear() === parseDate(today).getFullYear()
  return parseDate(date).toLocaleDateString('tr-TR', sameYear ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

// Ortak seçili gün çubuğu: ‹ Cuma, 11 Aralık ›. Ortadaki metne dokununca yerel tarih seçici açılır
// (görünmez date girdisi üst üste bindirilmiştir; tarayıcının kendi biçimi görünmez).
export default function DateBar() {
  const { date, today, setDate } = useSelectedDate()
  return (
    <div className="datebar">
      <button onClick={() => setDate(addDays(date, -1))} aria-label="Önceki gün">‹</button>
      <div className="datebar-mid">
        <span>{label(date, today)}</span>
        <input
          type="date"
          aria-label="Tarih seç"
          value={date}
          max={today}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          onClick={(e) => { try { e.currentTarget.showPicker?.() } catch { /* tarayıcı izin vermedi */ } }}
        />
      </div>
      {date !== today && <button className="small datebar-today" onClick={() => setDate(today)}>Bugün</button>}
      <button onClick={() => setDate(addDays(date, 1))} disabled={date >= today} aria-label="Sonraki gün">›</button>
    </div>
  )
}
