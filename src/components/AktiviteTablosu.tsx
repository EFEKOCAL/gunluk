// Geniş ekran görünümleri: aktiviteler satır satır karşılaştırılır; aynı ölçü hep aynı sütundadır.
import { formatDate, parseDate } from '../date'
import { fmt, fmtDuration } from '../format'
import { trainingTags, type zoneBounds } from '../sport'
import { PACE_TYPES, SPEED_TYPES, activityDate, fmtPace, kmhOf, paceOf, sportLabel, type Activity } from '../strava'

const kisaTarih = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' })

function hiz(a: Activity): string {
  const p = paceOf(a)
  if (!p) return ''
  if (PACE_TYPES.includes(a.sport_type)) return `${fmtPace(p)} /km`
  if (SPEED_TYPES.includes(a.sport_type)) return `${fmt(kmhOf(a)!, 1)} km/sa`
  return ''
}

export function AktiviteTablosu({ rows, bounds }: { rows: Activity[]; bounds: ReturnType<typeof zoneBounds> }) {
  return (
    <table className="akt-tablo">
      <thead>
        <tr><th>Tarih</th><th>Aktivite</th><th className="s">Mesafe</th><th className="s">Süre</th><th className="s">Tempo / hız</th><th className="s">Nabız</th><th className="s">Tırmanış</th><th>Neyi geliştirdi</th></tr>
      </thead>
      <tbody>
        {rows.map((a, i) => {
          const gun = activityDate(a)
          const ilk = i === 0 || activityDate(rows[i - 1]) !== gun
          const t = trainingTags(a, bounds)
          return (
            <tr key={a.id} className={ilk ? 'ilk' : ''}>
              <td className="muted" title={formatDate(gun)}>{ilk && kisaTarih(gun)}</td>
              <td><span className="ad" title={a.name ?? undefined}>{a.name ?? sportLabel(a.sport_type)}</span><small className="muted">{sportLabel(a.sport_type)}</small></td>
              <td className="s">{(a.distance_m ?? 0) > 0 ? <>{fmt(a.distance_m! / 1000, 1)} <small className="muted">km</small></> : ''}</td>
              <td className="s">{a.moving_time_s ? fmtDuration(a.moving_time_s) : ''}</td>
              <td className="s">{hiz(a)}</td>
              <td className="s">{a.avg_hr != null ? fmt(a.avg_hr, 0) : ''}</td>
              <td className="s">{(a.elevation_gain_m ?? 0) >= 1 ? <>{fmt(a.elevation_gain_m!, 0)} <small className="muted">m</small></> : ''}</td>
              <td className="etki">{t.tags.map((x) => (x.dots ? `${x.label} ${'●'.repeat(x.dots)}` : x.label)).join(' · ')}{t.tags.length > 0 && t.estimated && <span className="muted"> (tahmini)</span>}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// Bugün sekmesi: bugünkü karardan önce son günlerde ne yapıldığı.
export function SonAktiviteler({ acts }: { acts: Activity[] }) {
  if (!acts.length) return null
  return (
    <section className="card">
      <h2>Son aktiviteler</h2>
      <ul className="list">
        {acts.slice(0, 4).map((a) => {
          const km = (a.distance_m ?? 0) > 0
          const sure = a.moving_time_s ? fmtDuration(a.moving_time_s) : ''
          return (
            <li key={a.id}>
              <span>{sportLabel(a.sport_type)}<small className="alt">{[kisaTarih(activityDate(a)), km ? sure : '', a.avg_hr != null ? `nabız ${fmt(a.avg_hr, 0)}` : ''].filter(Boolean).join(' · ')}</small></span>
              <span className="deger">{km ? `${fmt(a.distance_m! / 1000, 1)} km` : sure}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
