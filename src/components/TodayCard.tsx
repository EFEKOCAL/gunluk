import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { addDays, daysBetween, parseDate } from '../date'
import { fmtNum, parseNum, toInput } from '../format'
import { useSelectedDate } from '../selectedDate'
import {
  habitRange, useAddReminder, useAutoSources, useDeleteReminder, useHabitLogs, useHabits, useReminders, useSetLog, useToggleReminder, useUpcomingReminders, useUpdateHabit,
} from '../data/habits'
import Progress from '../Progress'
import { isDone, scheduledOn, suggestion, targetAt, unitOf, valueOn, type Habit } from '../habits'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const DATIVE: Record<string, string> = { sayfa: 'sayfaya', dk: 'dakikaya', bardak: 'bardağa' }
const shortDate = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

// Hedef satırı: başlık + "0 / 10 sayfa" + ince bar. Elle girilenler dokunulabilir düğme, otomatikler düz satır.
function Goal({ habit, value, target, onClick, busy, expanded }: { habit: Habit; value: number; target: number; onClick?: () => void; busy?: boolean; expanded?: boolean }) {
  const done = isDone(value, target)
  const unit = unitOf(habit)
  const sub = [habit.cue, habit.source !== 'manual' ? 'otomatik' : ''].filter(Boolean).join(' · ')
  const body = (
    <>
      <span className="goal-head">
        <span className="goal-title">{habit.title}{done && habit.kind === 'amount' && <span className="goal-check" aria-hidden="true"> ✓</span>}</span>
        {habit.kind === 'amount' && <span className="goal-val">{fmtNum(value)} / {fmtNum(target)} {unit}</span>}
      </span>
      {sub && <small className="goal-sub">{sub}</small>}
      {habit.kind === 'amount' && <Progress thin kind="floor" value={value} target={target} label={habit.title} />}
    </>
  )
  return onClick ? (
    <button
      type="button"
      className={habit.kind === 'check' ? 'goal tik' : 'goal'}
      onClick={onClick}
      disabled={busy}
      aria-pressed={habit.kind === 'check' ? done : undefined}
      aria-expanded={habit.kind === 'amount' ? expanded : undefined}
    >
      {habit.kind === 'check' ? <><i className="tik-kutu" aria-hidden="true">{done && '✓'}</i><span>{body}</span></> : body}
    </button>
  ) : (
    <div className="goal">{body}</div>
  )
}

export default function TodayCard() {
  const { date, today } = useSelectedDate()
  const { logsFrom, autoFrom, to } = habitRange(date, today)
  const habitsQ = useHabits()
  const logsQ = useHabitLogs(logsFrom, to)
  const autoQ = useAutoSources(autoFrom, to)
  const remQ = useReminders(date, today)
  const upQ = useUpcomingReminders(today, date === today)
  const setLog = useSetLog()
  const updateHabit = useUpdateHabit()
  const addRem = useAddReminder()
  const delRem = useDeleteReminder()
  const toggleRem = useToggleReminder()

  const [openId, setOpenId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [text, setText] = useState('')
  const [chip, setChip] = useState<'first' | 'tomorrow' | 'pick'>('first')
  const [pickDate, setPickDate] = useState('')
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  const loading = habitsQ.isPending || logsQ.isPending || autoQ.isPending || remQ.isPending || (date === today && upQ.isPending)
  const loadErr = habitsQ.error ?? logsQ.error ?? autoQ.error ?? remQ.error ?? upQ.error
  const habits = habitsQ.data ?? []
  const logs = logsQ.data ?? []
  const reminders = remQ.data ?? []
  const upcoming = date === today ? upQ.data ?? [] : []
  const auto = autoQ.auto

  const valueFn = (h: Habit) => (d: string) => valueOn(h, d, logs, auto)
  const scheduled = habits.filter((h) => scheduledOn(h, date))
  // Bugünün okuma hedefi üstteki öneri kartında gösterilir (OneriCard); burada yinelenmez.
  const inAdvice = date === today ? scheduled.find((h) => h.source === 'reading') : undefined
  const shown = scheduled.filter((h) => h !== inAdvice)
  const suggestions = date === today
    ? habits.flatMap((h) => {
        const s = suggestion(h, today, valueFn(h))
        return s ? [{ h, s }] : []
      })
    : []

  const open = scheduled.find((h) => h.id === openId && h.kind === 'amount' && h.source === 'manual') ?? null

  function tap(h: Habit) {
    const v = valueOn(h, date, logs, auto)
    if (h.kind === 'check') {
      setErr('')
      setLog.mutate({ habit_id: h.id, date, value: v >= 1 ? 0 : 1 }, { onError: (e) => setErr(msg(e)) })
    } else if (openId === h.id) {
      setOpenId(null)
    } else {
      setOpenId(h.id)
      setAmount(v > 0 ? toInput(v) : '')
    }
  }

  function saveAmount(e: FormEvent) {
    e.preventDefault()
    if (!open) return
    const v = parseNum(amount) ?? 0
    if (!Number.isFinite(v) || v < 0) return setErr('Geçerli bir sayı gir.')
    setErr('')
    setLog.mutate({ habit_id: open.id, date, value: v }, { onSuccess: () => setOpenId(null), onError: (e2) => setErr(msg(e2)) })
  }

  const tomorrow = addDays(today, 1)
  function openNote() {
    setInfo('')
    setNoteOpen(true)
  }
  function closeNote() {
    setNoteOpen(false)
    setText('')
    setChip('first')
    setPickDate('')
  }

  function addReminder(e: FormEvent) {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    setErr('')
    setInfo('')
    const d = chip === 'first' ? date : chip === 'tomorrow' ? tomorrow : pickDate || tomorrow
    addRem.mutate({ date: d, text: t }, {
      onSuccess: () => { closeNote(); if (d !== date) setInfo(`${shortDate(d)} için eklendi`) },
      onError: (e2) => setErr(msg(e2)),
    })
  }

  const fail = (e: unknown) => setErr(msg(e))
  const empty = habits.length === 0 && reminders.length === 0 && upcoming.length === 0 && !noteOpen

  return (
    <section className="card compact today-card">
      <h2>{date === today ? 'Hedefler ve notlar' : 'Hedefler'}</h2>
      {loading ? (
        <p className="muted">Yükleniyor…</p>
      ) : loadErr ? (
        <>
          <p className="error">{msg(loadErr)}</p>
          <button onClick={() => { habitsQ.refetch(); logsQ.refetch(); autoQ.refetch(); remQ.refetch(); upQ.refetch() }}>Tekrar dene</button>
        </>
      ) : (
        <>
          {empty ? (
            <p className="alt-eylem">
              <Link to="/hedefler">+ Hedef ekle</Link><button className="linkbtn" onClick={openNote}>+ Not ekle</button>
            </p>
          ) : (
            <>
              {shown.length > 0 && (
                <div className="goals">
                  {shown.map((h) => (
                    <Goal
                      key={h.id}
                      habit={h}
                      value={valueOn(h, date, logs, auto)}
                      target={targetAt(h, date)}
                      onClick={h.source === 'manual' ? () => tap(h) : undefined}
                      busy={setLog.isPending && setLog.variables?.habit_id === h.id}
                      expanded={openId === h.id}
                    />
                  ))}
                </div>
              )}
              {open && (
                <form className="inlinekg today-amount" onSubmit={saveAmount}>
                  <span>{open.title}</span>
                  <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label={`${open.title} miktarı`} autoFocus />
                  <span className="muted">{unitOf(open)}</span>
                  <button className="primary small" disabled={setLog.isPending}>Kaydet</button>
                </form>
              )}

              {suggestions.map(({ h, s }) => {
                const unit = unitOf(h)
                const dat = DATIVE[unit]
                const toTxt = !unit ? fmtNum(s.to) : dat ? `${fmtNum(s.to)} ${dat}` : `${fmtNum(s.to)} ${unit} olarak`
                return (
                  <div key={h.id} className="suggest">
                    <p>
                      {!unit
                        ? `${h.title}: son 2 haftada ${s.done}/${s.scheduled} gün. Hedefi ${fmtNum(s.from)} → ${toTxt} yapalım mı?`
                        : s.type === 'up'
                          ? `${h.title}: son 2 haftada ${s.done}/${s.scheduled} gün. Hedefi ${fmtNum(s.from)} → ${toTxt} çıkaralım mı?`
                          : `${h.title}: son 2 haftada ${s.done}/${s.scheduled} gün. Hedefi ${fmtNum(s.from)} → ${toTxt} indirip sağlamlaştıralım mı?`}
                    </p>
                    <div className="actions">
                      <button
                        className="primary small"
                        disabled={updateHabit.isPending}
                        onClick={() => updateHabit.mutate(
                          { id: h.id, patch: { levels: [...h.levels, { from: today, target: s.to }], suggest_after: null } },
                          { onError: fail },
                        )}
                      >
                        {s.type === 'up' ? 'Artır' : 'İndir'}
                      </button>
                      <button
                        className="small"
                        disabled={updateHabit.isPending}
                        onClick={() => updateHabit.mutate({ id: h.id, patch: { suggest_after: addDays(today, 7) } }, { onError: fail })}
                      >
                        Şimdilik kalsın
                      </button>
                    </div>
                  </div>
                )
              })}

              {reminders.length > 0 && (
                <ul className="list">
                  {reminders.map((r) => (
                    <li key={r.id}>
                      <label className="radio">
                        <input type="checkbox" checked={Boolean(r.done_at)} disabled={toggleRem.isPending && toggleRem.variables?.id === r.id} onChange={(e) => toggleRem.mutate({ id: r.id, done: e.target.checked }, { onError: fail })} />
                        <span className={r.done_at ? 'muted rem-done' : undefined}>
                          {r.text}
                          {r.date < date && <small className="muted"> · {daysBetween(r.date, date)} gün önce</small>}
                        </span>
                      </label>
                      <button className="small" disabled={delRem.isPending && delRem.variables === r.id} onClick={() => delRem.mutate(r.id, { onError: fail })}>Sil</button>
                    </li>
                  ))}
                </ul>
              )}

              {upcoming.length > 0 && (
                <details className="upcoming">
                  <summary>Yaklaşan ({upcoming.length})</summary>
                  <ul className="list">
                    {upcoming.map((r) => (
                      <li key={r.id}>
                        <span><span className="muted">{shortDate(r.date)}</span> · {r.text}</span>
                        <button className="small" disabled={delRem.isPending && delRem.variables === r.id} onClick={() => delRem.mutate(r.id, { onError: fail })}>Sil</button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {noteOpen ? (
                <form className="today-add" onSubmit={addReminder} onKeyDown={(e: KeyboardEvent) => { if (e.key === 'Escape') closeNote() }}>
                  <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Not ya da yapılacak" maxLength={300} aria-label="Hatırlatma metni" autoFocus />
                  <div className="chips" role="group" aria-label="Tarih">
                    <button type="button" className={chip === 'first' ? 'active' : undefined} aria-pressed={chip === 'first'} onClick={() => setChip('first')}>
                      {date === today ? 'Bugün' : shortDate(date)}
                    </button>
                    <button type="button" className={chip === 'tomorrow' ? 'active' : undefined} aria-pressed={chip === 'tomorrow'} onClick={() => setChip('tomorrow')}>Yarın</button>
                    <button type="button" className={chip === 'pick' ? 'active' : undefined} aria-pressed={chip === 'pick'} onClick={() => { setChip('pick'); setPickDate((p) => p || tomorrow) }}>Tarih seç</button>
                    {chip === 'pick' && <input type="date" value={pickDate} onChange={(e) => setPickDate(e.target.value)} aria-label="Hatırlatma tarihi" />}
                  </div>
                  <div className="actions">
                    <button className="primary small" disabled={addRem.isPending || !text.trim()}>Ekle</button>
                    <button type="button" className="small" onClick={closeNote}>Vazgeç</button>
                  </div>
                </form>
              ) : (
                <p className="alt-eylem">
                  <button className="linkbtn" onClick={openNote}>+ Not ekle</button><Link to="/hedefler">Hedefleri düzenle</Link>
                </p>
              )}
            </>
          )}
          {info && <p className="muted" style={{ margin: '.5rem 0 0' }}><small>{info}</small></p>}
          {err && <p className="error" style={{ marginTop: '.5rem' }}>{err}</p>}
        </>
      )}
    </section>
  )
}
