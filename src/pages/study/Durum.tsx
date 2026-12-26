import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addDays, formatDate, todayStr, weekStart } from '../../date'
import { fmtNum, parseNum, toInput } from '../../format'
import { buildMemory, curve, examPlan, lostTime, type CourseMemory, type LostTime } from '../../studyMemory'
import { useCoursePlans, useDeleteCoursePlan, useSaveCoursePlan, type CoursePlan } from '../../data/coursePlans'
import Ipucu from '../../components/Ipucu'
import DersPlani from './DersPlani'
import { focusCourses, useAllSessions } from '../../data/plan'
import { courseRows, nextCourse } from '../../plan'
import { useGenis } from '../../genis'

const pct = (r: number) => Math.round(r * 100)
const shortDate = (s: string) => formatDate(s).replace(/\s?\d{4}$/, '')
const hours = (min: number) => fmtNum(Math.round(min / 6) / 10)
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

function LostLine({ t, label }: { t: LostTime; label: string }) {
  if (t.total === 0) return <p className="muted" style={{ margin: '.2rem 0' }}>{label}: odak bloğu yok.</p>
  if (t.lost === 0 && t.distractions === 0) return <p style={{ margin: '.2rem 0' }}>{label}: dikkatin dağılmadan geçti, güzel.</p>
  return (
    <p style={{ margin: '.2rem 0' }}>
      {label} dikkat dağınıklığına {Math.round(t.lost)} dk gitti (toplam sürenin %{pct(t.lost / t.total)} kadarı) · {t.distractions} dağılma
    </p>
  )
}

function PlanForm({ m, plan, today }: { m: CourseMemory; plan: CoursePlan | undefined; today: string }) {
  const save = useSaveCoursePlan()
  const del = useDeleteCoursePlan()
  const [exam, setExam] = useState(plan?.exam_date ?? '')
  const [target, setTarget] = useState(toInput(plan?.target_hours))
  const [error, setError] = useState('')

  function submit() {
    const th = target.trim() ? parseNum(target) : null
    if (th != null && !(th > 0 && th < 1000)) return setError('Hedef saat sıfırdan büyük bir sayı olmalı.')
    setError('')
    if (!exam && th == null) return plan ? del.mutate(m.key, { onError: (e) => setError(msg(e)) }) : undefined
    save.mutate({ course_key: m.key, exam_date: exam || null, target_hours: th }, { onError: (e) => setError('Kaydedilemedi: ' + msg(e)) })
  }

  return (
    <>
      <div className="row2" style={{ marginTop: '.5rem' }}>
        <label>
          Sınav tarihi
          <input type="date" value={exam} min={today} onChange={(e) => setExam(e.target.value)} />
        </label>
        <label>
          Hedef saat (isteğe bağlı)
          <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="40" />
        </label>
      </div>
      <button type="button" onClick={submit} disabled={save.isPending || del.isPending}>Kaydet</button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  )
}

const sinavi = (m: CourseMemory, plan: CoursePlan | undefined, today: string) =>
  plan?.exam_date && plan.exam_date > today ? examPlan(m, plan.exam_date, today) : null

// Listedeki satır. inline: ayrıntı satırın altında açılır (telefon); değilse yandaki kartta görünür (geniş ekran).
function CourseCard({ m, plan, today, open, inline, onToggle }: { m: CourseMemory; plan: CoursePlan | undefined; today: string; open: boolean; inline: boolean; onToggle: () => void }) {
  const ep = sinavi(m, plan, today)
  return (
    <li className={`ders${open && !inline ? ' secili' : ''}`}>
      <button type="button" className="linkrow" onClick={onToggle} aria-expanded={inline ? open : undefined} aria-pressed={inline ? undefined : open}>
        <span>
          {m.name}
          <small className="alt">{m.label} · {m.overdue || m.next === today ? 'tekrar günü geldi' : `sonraki tekrar ${shortDate(m.next)}`}</small>
        </span>
        <span className="sag">
          <span className="deger">%{pct(m.r)}</span>
          {ep && <small className="alt">sınava {ep.daysLeft} gün</small>}
        </span>
      </button>
      {open && inline && <CourseDetail m={m} plan={plan} today={today} />}
    </li>
  )
}

function CourseDetail({ m, plan, today }: { m: CourseMemory; plan: CoursePlan | undefined; today: string }) {
  const ep = sinavi(m, plan, today)
  const pts = useMemo(() => curve(m, today), [m, today])
  const doneH = m.totalNetMin / 60
  const left = plan?.target_hours != null ? Math.max(0, plan.target_hours - doneH) : null
  return (
        <div className="ders-ic">
          <dl className="stats">
            <div><dt>Son çalışma</dt><dd>{m.daysSince === 0 ? 'bugün' : `${m.daysSince} gün önce`}</dd></div>
            <div><dt>Bu hafta</dt><dd>{Math.round(m.weekNetMin)} dk</dd><small className="muted">toplam {hours(m.totalNetMin)} sa</small></div>
            <div><dt>Son 28 gün</dt><dd>{m.days28} gün</dd>{m.avgInterval != null && <small className="muted">ortalama {fmtNum(Math.round(m.avgInterval * 10) / 10)} günde bir</small>}</div>
          </dl>
          <p className="aciklama">Hatırlama tahmininin seyri</p>
          <div style={{ height: 160 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={pts.map((p) => ({ date: p.date, r: p.r == null ? null : pct(p.r) }))} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="date" tickFormatter={shortDate} stroke="var(--muted)" fontSize={11} minTickGap={32} />
                <YAxis domain={[0, 100]} unit="%" stroke="var(--muted)" fontSize={11} />
                <Tooltip content={({ active, payload, label }) => active && payload?.[0]?.value != null ? <Ipucu baslik={formatDate(String(label))}>Hatırlama tahmini %{payload[0].value}</Ipucu> : null} />
                <Line type="linear" dataKey="r" stroke="var(--accent)" strokeWidth={2} dot={false} connectNulls={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <PlanForm m={m} plan={plan} today={today} />

          {ep && (
            <div style={{ marginTop: '.75rem' }}>
              <p style={{ margin: '0 0 .3rem' }}>Önerilen tekrar günleri ({ep.dates.length})</p>
              <div className="chips">
                {ep.dates.map((d) => <span key={d}>{shortDate(d)}</span>)}
                {ep.dates.length === 0 && <span className="muted">Sınava kadar ek tekrar gerekmiyor.</span>}
              </div>
              <p className="muted" style={{ margin: '.4rem 0 0' }}>Plana uyarsan sınav günü hatırlama tahmini ~%{pct(ep.examR)}</p>
            </div>
          )}
          {plan?.target_hours != null && (
            <p style={{ margin: '.75rem 0 0' }}>
              Hedef: {fmtNum(Math.round(doneH * 10) / 10)} / {fmtNum(plan.target_hours)} saat
              {ep && left != null && left > 0 && ` · sınava kadar haftada ~${fmtNum(Math.round((left / (ep.daysLeft / 7)) * 10) / 10)} saat gerekir`}
              {left === 0 && ' · hedefe ulaştın'}
            </p>
          )}
        </div>
  )
}

export default function Durum() {
  const today = todayStr()
  const q = useAllSessions()
  const plansQ = useCoursePlans()
  const genis = useGenis()
  const [openKey, setOpenKey] = useState<string | null>(null)
  const sessions = q.data ?? []
  const memory = useMemo(() => buildMemory(sessions, today), [sessions, today])
  const wk = lostTime(sessions, weekStart(today), today)
  const four = lostTime(sessions, addDays(today, -27), today)
  const fourRows = [...four.byCourse.values()].filter((c) => c.lost > 0).sort((a, b) => b.lost - a.lost)

  if (q.isPending) return <p className="muted">Yükleniyor…</p>
  if (q.error) return <p className="error" role="alert">{msg(q.error)}</p>
  const plan = plansQ.data && <DersPlani sessions={sessions} plans={plansQ.data} today={today} />
  if (sessions.length === 0) return <>{plan}<section className="card"><p className="muted" style={{ margin: 0 }}>Henüz ders oturumu yok. Çalışma girişinden bir odak bloğu başlat.</p></section></>

  // Geniş ekranda bir ders hep açık durur: seçilen, yoksa planın sıradaki dersi.
  const siradaki = plansQ.data && nextCourse(courseRows(sessions, new Map([...plansQ.data].map(([k, v]) => [k, v.exam_date])), focusCourses(), today))?.key
  const secili = memory.find((m) => m.key === openKey) ?? memory.find((m) => m.key === siradaki) ?? memory[0]
  const hata = plansQ.error && <p className="error" role="alert">{msg(plansQ.error)}</p>
  const dersler = (
    <>
      {memory.length > 0 && (
        <section className="card">
          <h2>Dersler</h2>
          <p className="aciklama" style={{ marginTop: '-.25rem' }}>Yüzde: bugün sorulsa ne kadarını hatırlarsın (tahmin). {genis ? 'Ayrıntı için ders seç.' : 'Ayrıntı ve sınav tarihi için derse dokun.'}</p>
          <ul className="list">
            {memory.map((m) => (
              <CourseCard
                key={m.key} m={m} plan={plansQ.data?.get(m.key)} today={today}
                inline={!genis} open={genis ? secili?.key === m.key : openKey === m.key} onToggle={() => setOpenKey(!genis && openKey === m.key ? null : m.key)}
              />
            ))}
          </ul>
        </section>
      )}
      {memory.length === 0 && <section className="card"><p className="muted" style={{ margin: 0 }}>Henüz tekrar sayılacak gün yok: bir derste günde en az 10 net dakika çalışınca hafıza tahmini başlar.</p></section>}
    </>
  )
  const kayip = (
      <section className="card">
        <h2>Kaybedilen süre</h2>
        <LostLine t={wk.all} label="Bu hafta" />
        <LostLine t={four.all} label="Son 4 hafta" />
        {fourRows.length > 0 && (
          <ul className="list" style={{ marginTop: '.5rem' }}>
            {fourRows.map((c) => <li key={c.name}><span>{c.name}<small className="alt">{c.distractions} dağılma</small></span><span className="muted">{Math.round(c.lost)} dk</span></li>)}
          </ul>
        )}
        <p className="muted" style={{ margin: '.5rem 0 0' }}><small>Dağılmak insani; asıl kazanç, fark edip geri dönmek.</small></p>
      </section>
  )
  const nasil = (
      <details className="card">
        <summary>Bu nasıl hesaplanıyor?</summary>
        <p className="muted" style={{ marginBottom: 0 }}>
          Bu bir tahmindir: ders düzeyinde, çalışma günlerinden hesaplanır; kavram bazında ölçüm Ders kaynakları'ndadır. Model: FSRS unutma eğrisi R = (1 + t/9S)⁻¹;
          her başarılı tekrar hafıza gücünü artırır, unutmaya yakınken yapılan tekrar daha çok artırır (aralıklı tekrar etkisi; Cepeda 2006, Ebbinghaus 1885).
          Yalnızca odak bloğu olan günler başarılı tekrar sayılır; Ders kaynakları'nda cevaplanan sorular varsa doğruluk kullanılır.
          Bir oturum dersin yalnızca bir kısmını tekrar ettiği için kazanç kavram düzeyindekinin yarısı sayılır ve tekrar aralığı en fazla 14 gündür.
        </p>
      </details>
  )

  if (!genis) return <>{plan}{hata}{dersler}{kayip}{nasil}</>
  return (
    <div className="genis">
      {hata}
      <div className="sutunlar durum-izgara">
        <div>{dersler}</div>
        <div>
          {secili && !plansQ.isPending && (
            <section className="card">
              <h2>{secili.name}</h2>
              <CourseDetail key={secili.key} m={secili} plan={plansQ.data?.get(secili.key)} today={today} />
            </section>
          )}
        </div>
        <div>{plan}{kayip}{nasil}</div>
      </div>
    </div>
  )
}
