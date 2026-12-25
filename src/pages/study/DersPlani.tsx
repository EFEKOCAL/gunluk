import { useState } from 'react'
import { formatDate } from '../../date'
import { fmtMin } from '../../format'
import Progress from '../../Progress'
import type { Session } from '../../study'
import { useDeleteCoursePlan, useSaveCoursePlan, type CoursePlan } from '../../data/coursePlans'
import { focusCourses, studyGoal } from '../../data/plan'
import { blocksFor, courseRows, nextCourse, studyTotals } from '../../plan'

const shortDate = (s: string) => formatDate(s).replace(/\s?\d{4}$/, '')

// Ana sayfadaki ders önerisinin ayrıntısı: bugünün hedefi, final tarihleri, kurallar.
export default function DersPlani({ sessions, plans, today }: { sessions: Session[]; plans: Map<string, CoursePlan>; today: string }) {
  const save = useSaveCoursePlan()
  const del = useDeleteCoursePlan()
  const [error, setError] = useState('')
  const p = { goal: studyGoal(), done: studyTotals(sessions).get(today) ?? 0 }
  const rows = courseRows(sessions, new Map([...plans].map(([k, v]) => [k, v.exam_date])), focusCourses(), today)
  const c = nextCourse(rows)
  const left = Math.max(0, p.goal - p.done)
  const b = blocksFor(left)

  function setExam(key: string, v: string) {
    setError('')
    const onError = (e: Error) => setError('Kaydedilemedi: ' + e.message)
    const target = plans.get(key)?.target_hours ?? null
    if (!v && target == null) { if (plans.has(key)) del.mutate(key, { onError }) } // boş satır tutulmaz
    else save.mutate({ course_key: key, exam_date: v || null, target_hours: target }, { onError })
  }

  return (
    <section className="card">
      <h2>Ders planı</h2>
      <p className="big">{Math.round(p.done)} <small>/ {p.goal} dk bugün</small></p>
      <Progress thin kind="floor" value={p.done} target={p.goal} label="Bugünün ders hedefi" />
      {left >= 5 && <p className="muted">{[`kalan ${b.n} × ${b.len} dk`, c && `sıradaki ${c.name}`, c?.daysLeft != null && `sınava ${c.daysLeft} gün`].filter(Boolean).join(' · ')}</p>}
      {rows.length > 0 && (
        <details style={{ marginTop: '.75rem' }} open={rows.every((r) => !r.exam)}>
          <summary>Final tarihleri ({rows.filter((r) => r.exam).length}/{rows.length})</summary>
          <p className="muted" style={{ margin: '.25rem 0' }}><small>Sıradaki ders bu tarihlere göre seçilir.</small></p>
          <ul className="list">
            {rows.map((r) => (
              <li key={r.key}>
                <span>{r.name}<small className="muted" style={{ display: 'block' }}>{r.netMin > 0 ? `toplam ${fmtMin(r.netMin)}` : 'henüz blok yok'}</small></span>
                <input type="date" aria-label={`${r.name} final tarihi`} defaultValue={r.exam ?? ''} key={r.exam ?? ''} onBlur={(e) => { if (e.target.value !== (r.exam ?? '')) setExam(r.key, e.target.value) }} />
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      <details style={{ marginTop: '.5rem' }}>
        <summary>Bu nasıl hesaplanıyor?</summary>
        <p className="muted" style={{ fontSize: '.85rem', marginBottom: 0 }}>
          Günlük hedef sabittir ve net çalışma süresidir (dağıldığın süre sayılmaz). Çalışma geçmişindeki "Günlük hedef" alanından değişir. Boş geçen gün borç yazılmaz.
          Süre, sınavın yakınlığına ve son 3 haftada az çalışılana göre paylaştırılır; sınavı yarın olan ders öne geçer. Hiç sınav tarihi
          yoksa en uzun süredir bakmadığın ders seçilir.
          Bu sayılar temkinli varsayımlardır, kanıtlanmış eşikler değildir.
        </p>
      </details>
    </section>
  )
}
