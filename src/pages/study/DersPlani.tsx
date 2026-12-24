import { useState } from 'react'
import { formatDate } from '../../date'
import { fmtMin } from '../../format'
import Progress from '../../Progress'
import type { Session } from '../../study'
import { useDeleteCoursePlan, useSaveCoursePlan, type CoursePlan } from '../../data/coursePlans'
import { focusCourses } from '../../data/plan'
import { STUDY_RULE, blocksFor, courseRows, nextCourse, preview, ramp, studyTotals } from '../../plan'

const shortDate = (s: string) => formatDate(s).replace(/\s?\d{4}$/, '')

// Ana sayfadaki ders önerisinin ayrıntısı: bugünün hedefi, önümüzdeki günler, final tarihleri, kurallar.
export default function DersPlani({ sessions, plans, today }: { sessions: Session[]; plans: Map<string, CoursePlan>; today: string }) {
  const save = useSaveCoursePlan()
  const del = useDeleteCoursePlan()
  const [error, setError] = useState('')
  const p = ramp(studyTotals(sessions), today, STUDY_RULE)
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
      <p style={{ margin: 0 }}><strong>Bugün {fmtMin(p.goal)}</strong>{left >= 5 && ` · ${b.n} × ${b.len} dk`} <span className="muted">· yapılan {fmtMin(p.done)}</span></p>
      <Progress thin kind="floor" value={p.done} target={p.goal} label="Bugünün ders hedefi" />
      {c && left >= 5 && <p style={{ margin: 0 }}>Sıradaki: {c.name}{c.daysLeft != null && ` · sınava ${c.daysLeft} gün`}</p>}
      {p.restarted && (
        <p className="muted" style={{ margin: '.25rem 0 0' }}>
          <small>{p.base != null ? `Yeniden başlangıç: son 3 çalışma gününün ortancası ${fmtMin(p.base)}, yarısıyla başlıyoruz.` : 'Henüz blok kaydı yok, küçük başlıyoruz.'}</small>
        </p>
      )}

      <p style={{ margin: '.75rem 0 .3rem' }}>Her gün tutarsa</p>
      <div className="chips">
        {preview(p, today, STUDY_RULE, 7).map((d, i) => (
          <span key={d.date} className="muted" style={{ border: '1px solid var(--border)', borderRadius: 99, padding: '.15rem .6rem', fontSize: '.85rem' }}>{i === 0 ? 'Bugün' : shortDate(d.date)} · {fmtMin(d.goal)}</span>
        ))}
      </div>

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
          Plan saklanmaz, odak bloklarının net süresinden her seferinde yeniden hesaplanır. Hedefin en az %80'i yapılırsa ertesi gün 15 dk artar, azı yapılırsa
          aynı kalır. Bir gün boş geçerse hedef değişmez, borç yazılmaz. Üst üste 2 boş günden sonra son 3 çalışma gününün ortancasının yarısından (en az 20 dk) yeniden
          başlar. Tavan günde 4 saat. Süre, sınavın yakınlığına ve son 3 haftada az çalışılana göre paylaştırılır; sınavı yarın olan ders öne geçer. Hiç sınav tarihi
          yoksa en uzun süredir bakmadığın ders seçilir.
          Bu sayılar temkinli varsayımlardır, kanıtlanmış eşikler değildir.
        </p>
      </details>
    </section>
  )
}
