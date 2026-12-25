import { addDays, parseDate } from '../date'
import { useSelectedDate } from '../selectedDate'
import Ikon from './Ikon'

// Üst satır ve altındaki soluk satır: "Bugün / 26 Aralık Cumartesi" ya da "11 Aralık / Cuma".
function label(date: string, today: string): [string, string] {
  const p = parseDate(date)
  const day = p.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })
  const wd = p.toLocaleDateString('tr-TR', { weekday: 'long' })
  if (date === today) return ['Bugün', `${day} ${wd}`]
  if (date === addDays(today, -1)) return ['Dün', `${day} ${wd}`]
  return [day, p.getFullYear() === parseDate(today).getFullYear() ? wd : `${wd}, ${p.getFullYear()}`]
}

// Ortak seçili gün çubuğu: solda gün, sağda ‹ ›. Ortadaki metne dokununca yerel tarih seçici açılır
// (görünmez date girdisi üst üste bindirilmiştir; tarayıcının kendi biçimi görünmez).
export default function DateBar() {
  const { date, today, setDate } = useSelectedDate()
  const [ad, alt] = label(date, today)
  return (
    <div className="datebar">
      <div className="datebar-mid">
        <span>{ad}</span>
        <small>{alt}</small>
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
      <button onClick={() => setDate(addDays(date, -1))} aria-label="Önceki gün"><Ikon ad="geri" /></button>
      <button onClick={() => setDate(addDays(date, 1))} disabled={date >= today} aria-label="Sonraki gün"><Ikon ad="ileri" /></button>
    </div>
  )
}
