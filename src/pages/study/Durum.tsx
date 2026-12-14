import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../../supabase'
import { fetchAllPages } from '../../lib/fetchAll'
import { addDays, formatDate, todayStr, weekStart } from '../../date'
import { fmtNum, parseNum, toInput } from '../../format'
import { SESSION_COLS, toSession, type Session } from '../../study'
import { buildMemory, curve, examPlan, lostTime, type CourseMemory, type LostTime } from '../../studyMemory'
import { useCoursePlans, useDeleteCoursePlan, useSaveCoursePlan, type CoursePlan } from '../../data/coursePlans'

const pct = (r: number) => Math.round(r * 100)
const shortDate = (s: string) => formatDate(s).replace(/\s?\d{4}$/, '')
const hours = (min: number) => fmtNum(Math.round(min / 6) / 10)
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

function useAllSessions() {
  return useQuery({
    queryKey: ['study_sessions', 'durum'],
    staleTime: 0, // Kendine Gel dışarıdan blok ekler
    queryFn: async (): Promise<Session[]> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('study_sessions').select(SESSION_COLS).order('started_at', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Oturumlar yüklenemedi: ' + error.message)
      return data.map(toSession)
    },
  })
}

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

function CourseCard({ m, plan, today, open, onToggle }: { m: CourseMemory; plan: CoursePlan | undefined; today: string; open: boolean; onToggle: () => void }) {
  const exam = plan?.exam_date && plan.exam_date > today ? plan.exam_date : null
  const ep = exam ? examPlan(m, exam, today) : null
  const pts = useMemo(() => (open ? curve(m, today) : []), [open, m, today])
  const doneH = m.totalNetMin / 60
  const left = plan?.target_hours != null ? Math.max(0, plan.target_hours - doneH) : null

  return (
    <section className="card">
      <button type="button" onClick={onToggle} aria-expanded={open} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%' }}>
        <h2 style={{ margin: 0 }}>{m.name}</h2>
        <p style={{ margin: '.25rem 0 0' }}>
          <strong>{m.label}</strong> <span className="muted">· Hatırlama tahmini %{pct(m.r)}</span>
        </p>
        <div className="progress thin"><div className={'fill' + (m.r < 0.5 ? ' over' : '')} style={{ width: `${pct(m.r)}%` }} /></div>
        <p className="muted" style={{ margin: 0 }}>
          Son çalışma: {m.daysSince === 0 ? 'bugün' : `${m.daysSince} gün önce`} · {m.overdue || m.next === today ? 'Tekrar günü geldi' : `Sonraki tekrar: ${shortDate(m.next)}`}
        </p>
        <p className="muted" style={{ margin: 0 }}>
          Son 28 günde {m.days28} gün{m.avgInterval != null ? ` · ortalama ${fmtNum(Math.round(m.avgInterval * 10) / 10)} günde bir` : ''}
        </p>
        <p className="muted" style={{ margin: 0 }}>Toplam {hours(m.totalNetMin)} sa · bu hafta {Math.round(m.weekNetMin)} dk</p>
        {ep && <p style={{ margin: '.25rem 0 0' }}>Sınava {ep.daysLeft} gün</p>}
      </button>

      {open && (
        <>
          <div style={{ height: 160, marginTop: '.75rem' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={pts.map((p) => ({ date: p.date, r: p.r == null ? null : pct(p.r) }))} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="date" tickFormatter={shortDate} stroke="var(--muted)" fontSize={11} minTickGap={32} />
                <YAxis domain={[0, 100]} unit="%" stroke="var(--muted)" fontSize={11} />
                <Tooltip
                  formatter={(v) => [`%${v}`, 'Hatırlama tahmini']}
                  labelFormatter={(l) => formatDate(String(l))}
                  contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text)' }}
                />
                <Line type="linear" dataKey="r" stroke="var(--accent)" strokeWidth={2} dot={false} connectNulls={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <PlanForm m={m} plan={plan} today={today} />

          {ep && (
            <div style={{ marginTop: '.75rem' }}>
              <p style={{ margin: '0 0 .3rem' }}>Önerilen tekrar günleri ({ep.dates.length})</p>
              <div className="chips">
                {ep.dates.map((d) => <span key={d} className="muted" style={{ border: '1px solid var(--border)', borderRadius: 99, padding: '.15rem .6rem', fontSize: '.85rem' }}>{shortDate(d)}</span>)}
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
        </>
      )}
    </section>
  )
}

export default function Durum() {
  const today = todayStr()
  const q = useAllSessions()
  const plansQ = useCoursePlans()
  const [openKey, setOpenKey] = useState<string | null>(null)
  const sessions = q.data ?? []
  const memory = useMemo(() => buildMemory(sessions, today), [sessions, today])
  const wk = lostTime(sessions, weekStart(today), today)
  const four = lostTime(sessions, addDays(today, -27), today)
  const fourRows = [...four.byCourse.values()].filter((c) => c.lost > 0).sort((a, b) => b.lost - a.lost)

  if (q.isPending) return <p className="muted">Yükleniyor…</p>
  if (q.error) return <p className="error" role="alert">{msg(q.error)}</p>
  if (sessions.length === 0) return <section className="card"><p className="muted" style={{ margin: 0 }}>Henüz ders oturumu yok. Dersler sekmesinden bir odak bloğu başlat.</p></section>

  return (
    <>
      {memory.map((m) => (
        <CourseCard
          key={m.key} m={m} plan={plansQ.data?.get(m.key)} today={today}
          open={openKey === m.key} onToggle={() => setOpenKey(openKey === m.key ? null : m.key)}
        />
      ))}
      {memory.length === 0 && <section className="card"><p className="muted" style={{ margin: 0 }}>Henüz tekrar sayılacak gün yok: bir derste günde en az 10 net dakika çalışınca hafıza tahmini başlar.</p></section>}

      <section className="card">
        <h2>Kaybedilen süre</h2>
        <LostLine t={wk.all} label="Bu hafta" />
        <LostLine t={four.all} label="Son 4 hafta" />
        {fourRows.length > 0 && (
          <ul className="list" style={{ marginTop: '.5rem' }}>
            {fourRows.map((c) => <li key={c.name}>{c.name}: {Math.round(c.lost)} dk · {c.distractions} dağılma</li>)}
          </ul>
        )}
        <p className="muted" style={{ margin: '.5rem 0 0' }}><small>Dağılmak insani; asıl kazanç, fark edip geri dönmek.</small></p>
      </section>

      <details className="card">
        <summary>Bu nasıl hesaplanıyor?</summary>
        <p className="muted" style={{ marginBottom: 0 }}>
          Bu bir tahmindir: ders düzeyinde, çalışma günlerinden hesaplanır; kavram bazında ölçüm Kalıcı'dadır. Model: FSRS unutma eğrisi R = (1 + t/9S)⁻¹;
          her başarılı tekrar hafıza gücünü artırır, unutmaya yakınken yapılan tekrar daha çok artırır (aralıklı tekrar etkisi; Cepeda 2006, Ebbinghaus 1885).
          Yalnızca odak bloğu olan günler başarılı tekrar sayılır; Kalıcı'da cevaplanan sorular varsa doğruluk kullanılır.
          Bir oturum dersin yalnızca bir kısmını tekrar ettiği için kazanç kavram düzeyindekinin yarısı sayılır ve tekrar aralığı en fazla 14 gündür.
        </p>
      </details>
    </>
  )
}
