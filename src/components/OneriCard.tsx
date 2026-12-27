import { kuvvetGunuMu } from '../vucutHaritasi'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { formatDate } from '../date'
import { fmt, fmtMin, fmtNum } from '../format'
import Progress from '../Progress'
import { usePusula } from '../data/checkin'
import { useHabits, useKneePain } from '../data/habits'
import { useAllActivities, useReading, useStudyPlan } from '../data/plan'
import { scheduledOn, targetAt } from '../habits'
import { HIT, READ_RULE, ramp } from '../plan'
import { useGym } from '../data/gym'
import { gymlaBirlestir } from '../gym'
import { useGuest } from '../data/local'
import { defaultFreq, fmtKmRange, nextWorkout, returnPlan, runMinutes } from '../sport'
import { activityDate } from '../strava'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const shortDate = (d: string) => formatDate(d).replace(/\s?\d{4}$/, '')

function Row({ to, name, goal, sub, done, children }: { to: string; name: string; goal: string; sub?: string; done?: boolean; children?: ReactNode }) {
  return (
    <Link to={to} className="goal oneri">
      <span className="goal-head">
        <span className="goal-title">{name}{done && <span className="goal-check"> ✓</span>}</span>
        <span className="oneri-goal">{goal}</span>
      </span>
      {sub && <small className="goal-sub">{sub}</small>}
      {children}
    </Link>
  )
}

const Wait = ({ name, error }: { name: string; error: unknown }) =>
  <p className={error ? 'error' : 'muted'} style={{ margin: 0 }}>{name}: {error ? msg(error) : 'yükleniyor…'}</p>

function Ders({ today }: { today: string }) {
  const { data, error } = useStudyPlan(today)
  if (!data) return <Wait name="Ders" error={error} />
  const { p, course: c, goal, blocks: b, hit } = data
  const sub = hit
    ? 'Bugünlük tamam'
    : [
        `${b.n} × ${b.len} dk`,
        c && `sıradaki ${c.name}${c.daysLeft != null ? ` (sınava ${c.daysLeft} gün)` : ''}`,
      ].filter(Boolean).join(' · ')
  return (
    <Row to="/calisma" name="Ders" goal={p.done > 0 ? `${Math.round(p.done)} / ${goal} dk` : fmtMin(goal)} sub={sub} done={hit}>
      <Progress thin kind="floor" value={p.done} target={goal} label="Ders" />
    </Row>
  )
}

function Okuma({ today }: { today: string }) {
  const q = useReading()
  const habits = useHabits()
  const err = q.error ?? habits.error
  if (err || !q.data || !habits.data) return <Wait name="Okuma" error={err} />
  // Elle kurulmuş okuma hedefi varsa o geçerli: aynı sayfada iki farklı sayı olmasın.
  const own = habits.data.filter((h) => h.source === 'reading')
  const habit = own.find((h) => scheduledOn(h, today))
  if (own.length && !habit) return null
  const p = ramp(q.data.pages, today, READ_RULE)
  const goal = habit ? targetAt(habit, today) : p.goal
  const done = p.done >= goal * (habit ? 1 : HIT)
  const sub = [
    q.data.current?.title ?? 'Okuduğun kitabı seç',
    habit ? 'Hedefler\'deki hedefin' : p.next > p.goal && (done ? `yarın ${p.next} sayfa` : `tutarsa yarın ${p.next} sayfa`),
  ].filter(Boolean).join(' · ')
  return (
    <Row to="/okuma" name="Okuma" goal={p.done > 0 ? `${fmtNum(p.done)} / ${fmtNum(goal)} sayfa` : `${fmtNum(goal)} sayfa`} sub={sub} done={done}>
      <Progress thin kind="floor" value={p.done} target={goal} label="Okuma" />
    </Row>
  )
}

// Spor sayfasındaki "Sıradaki antrenman" ile aynı kurallar ve aynı haftalık sıklık ayarı.
function Spor({ today }: { today: string }) {
  const q = useAllActivities()
  const pain = useKneePain(today)
  const { run } = usePusula(today)
  const gym = useGym().data // defter yüklenemezse öneri onsuz verilir
  const err = q.error ?? pain.error
  if (err || !q.data || !pain.data) return <Wait name="Spor" error={err} />
  const acts = gymlaBirlestir(q.data, gym ?? [])
  const mine = acts.filter((a) => activityDate(a) === today)
  if (mine.length) return <Row to="/spor?sekme=bugun" name="Spor" goal={mine.some((a) => a.moving_time_s) ? fmtMin(mine.reduce((s, a) => s + (a.moving_time_s ?? 0), 0) / 60) : 'Gym'} sub="Bugünkü spor yapıldı" done />
  if (pain.data.active.length) return <Row to="/spor?sekme=bugun" name="Spor" goal="Koşu yok" sub="Aktif diz ağrısı notun var; geçtiyse notu tikle" />
  if (run === 'stop') return <Row to="/spor?sekme=bugun" name="Spor" goal="Koşu yok" sub="Bugün keskin ya da eklemde ağrı işaretledin; sürerse hekime ya da fizyoterapiste danış." />
  if (run === 'rest') return <Row to="/spor?sekme=bugun" name="Spor" goal="Bugün dinlen" sub="Kas yorgunluğu çok ağır; koşu yerine dinlenme ya da hafif yürüyüş." />
  const saved = Number(localStorage.getItem('spor_haftalik_kosu')) // SporKartlari FREQ_KEY
  const freq = saved >= 1 && saved <= 4 ? saved : defaultFreq(acts)
  const plan = returnPlan(acts, freq, pain.data.clearedOn)
  const kuvvet = (run === 'normal' || run === 'easy') && kuvvetGunuMu(acts, today)
  if (plan) {
    const s = plan.steps[0]
    const km = fmtKmRange(s.fromKm, s.km)
    const min = runMinutes(acts, s.fromKm, s.km)
    if (s.date !== today) return <Row to="/spor?sekme=bugun" name="Spor" goal={kuvvet ? '20 dk bacak kuvveti' : 'Dinlen'} sub={`Sıradaki koşu ${shortDate(s.date)} · ${km}`} />
    const rest = run === 'easyOrRest' ? ' · istersen dinlen' : ''
    return <Row to="/spor?sekme=bugun" name="Spor" goal={`${km} koşu`} sub={(min ? `${min} · ` : '') + (plan.walkRun ? 'Kolay tempo, gerekirse yürüyüş arası · dönüş planı' : 'Kolay tempo · dönüş planı') + rest} />
  }
  const w = nextWorkout(acts, freq, run, pain.data.clearedOn)
  if (w?.tur === 'dinlen' && kuvvet) return <Row to="/spor?sekme=bugun" name="Spor" goal="20 dk bacak kuvveti" sub={w.detail} />
  return w ? <Row to="/spor?sekme=bugun" name="Spor" goal={w.title} sub={w.detail} /> : <Row to="/spor?sekme=bugun" name="Spor" goal="20 dk yürüyüş" sub="Koşu kaydı gelince öneri geçmişine göre hesaplanır" />
}

// Gün sayfasının başı: bugün için ders, okuma ve spor önerisi (yalnızca bugün seçiliyken gösterilir).
export default function OneriCard({ today }: { today: string }) {
  const guest = useGuest()
  return (
    <section className="card compact">
      <div className="kart-bas"><h2>Bugün için öneri</h2>{!guest && <Link to="/calisma?sekme=durum">Ders planı</Link>}</div>
      <div className="goals">
        <Ders today={today} />
        <Okuma today={today} />
        <Spor today={today} />
      </div>
      <p className="aciklama">Son günlerde yaptıklarına göre hesaplanır.</p>
    </section>
  )
}
