import { useMemo, useState, type ReactNode } from 'react'
import { addDays, formatDate, todayStr, weekStart } from '../date'
import Ikon from '../components/Ikon'
import { computeTrend, trendAt } from '../trend'
import { fmt, fmtDuration, fmtMin, fmtNum, signed } from '../format'
import { fiberTarget, measuredExpenditure, targetsFor } from '../nutrition'
import { loadSeries } from '../sport'
import { fmtClock, sleepStats } from '../sleep'
import { foodWeek, habitWeek, sportWeek, studyWeek, weightWeek } from '../week'
import { useProfile } from '../data/profile'
import { useWeightWindow } from '../data/weights'
import { useIntake } from '../data/intake'
import { useSleepRange } from '../data/sleep'
import { useAutoSources, useHabitLogs, useHabits } from '../data/habits'
import { useAllActivities, useWeekRows } from '../data/week'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))

// Önceki haftaya fark (soluk, küçük). İkisinden biri yoksa boş.
const diff = (cur: number | null, prev: number | null, digits = 0, unit = '') =>
  cur != null && prev != null ? <small className="muted"> {signed(cur - prev, digits)}{unit && ` ${unit}`}</small> : null

function Line({ label, value, extra }: { label: string; value: ReactNode; extra?: ReactNode }) {
  return (
    <li>
      <span className="muted">{label}</span>
      <span>{value}{extra}</span>
    </li>
  )
}

function Section({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  return (
    <section className="card compact">
      <h2>{title}</h2>
      {empty ? <p className="muted" style={{ margin: 0 }}>Bu hafta kayıt yok</p> : <ul className="list">{children}</ul>}
    </section>
  )
}

export default function Hafta() {
  const today = todayStr()
  const [ws, setWs] = useState(weekStart(today))
  const we = addDays(ws, 6)
  const prev = addDays(ws, -7)
  const ref = we < today ? we : today // hedef ve ana kilo için bakılan gün
  const current = ws === weekStart(today)

  const profileQ = useProfile()
  const wQ = useWeightWindow(ref)
  const intakeQ = useIntake(addDays(ws, -28), we)
  const rowsQ = useWeekRows(prev, we)
  const sleepQ = useSleepRange(prev, we)
  const actsQ = useAllActivities()
  const habitsQ = useHabits()
  const logsQ = useHabitLogs(prev, we)
  const autoQ = useAutoSources(prev, we)

  const queries = [profileQ, wQ, intakeQ, rowsQ, sleepQ, actsQ, habitsQ, logsQ, autoQ]
  const error = queries.find((q) => q.isError)?.error
  const ready = queries.every((q) => !q.isPending)

  const profile = profileQ.data ?? null
  const trend = useMemo(() => computeTrend(wQ.data ?? []), [wQ.data])
  const ana = trendAt(trend, ref)
  const measure = useMemo(() => measuredExpenditure(intakeQ.data ?? [], trend, ref), [intakeQ.data, trend, ref])
  const targets = targetsFor(profile, ana, measure, ref)
  const load = useMemo(() => loadSeries(actsQ.data ?? []).days, [actsQ.data])

  const wk = (from: string) => weightWeek(wQ.data ?? [], from)
  const food = (from: string) => foodWeek(intakeQ.data ?? [], rowsQ.data?.meals ?? [], rowsQ.data?.water ?? [], from, targets.protein)
  const sport = (from: string) => sportWeek(actsQ.data ?? [], load, from, today)
  const study = (from: string) => studyWeek(rowsQ.data?.sessions ?? [], autoQ.auto.pages, from)
  const sleep = (from: string) => sleepStats((sleepQ.data ?? []).filter((l) => l.date >= from && l.date <= addDays(from, 6)))

  const w = wk(ws), wp = wk(prev)
  const f = food(ws), fp = food(prev)
  const s = sport(ws), sp = sport(prev)
  const st = study(ws), stp = study(prev)
  const sl = sleep(ws), slp = sleep(prev)
  const hb = habitWeek(habitsQ.data ?? [], logsQ.data ?? [], autoQ.auto, ws, today)

  const fiberT = fiberTarget(targets.kcal)
  const none = <span className="muted">—</span>

  return (
    <div className="genis">
      <div className="datebar">
        <div className="datebar-mid" style={{ cursor: 'auto' }}>
          <span>{formatDate(ws).replace(/ \d{4}$/, '')} – {formatDate(we)}</span>
          <small>{current ? 'devam ediyor' : 'tamamlandı'}</small>
        </div>
        <button onClick={() => setWs(addDays(ws, -7))} aria-label="Önceki hafta"><Ikon ad="geri" /></button>
        <button onClick={() => setWs(addDays(ws, 7))} disabled={current} aria-label="Sonraki hafta"><Ikon ad="ileri" /></button>
      </div>

      {error ? <p className="error">{msg(error)}</p> : null}
      {!ready && !error ? <p className="muted">Yükleniyor…</p> : null}

      {ready && (
        <div className="sutunlar hafta-izgara">
          <Section title="Kilo" empty={w.count === 0}>
            <Line label="Haftalık ortalama" value={w.avg != null ? `${fmt(w.avg)} kg` : none} extra={diff(w.avg, wp.avg, 1, 'kg')} />
            <Line label="Tartı" value={`${w.count}`} />
          </Section>

          <Section title="Yemek" empty={f.recorded === 0 && f.avgWater == null}>
            <Line label="Kayıtlı gün" value={`${f.recorded} / 7`} extra={diff(f.recorded, fp.recorded)} />
            <Line
              label="Ortalama kalori"
              value={f.avgKcal != null ? `${fmt(f.avgKcal, 0)} kcal` : none}
              extra={<>{targets.kcal != null && f.avgKcal != null && <small className="muted"> · hedef {fmt(targets.kcal, 0)}</small>}{diff(f.avgKcal, fp.avgKcal, 0)}</>}
            />
            <Line label="Protein hedefi tutan gün" value={f.proteinDays != null ? `${f.proteinDays} / ${f.ok}` : none} extra={diff(f.proteinDays, fp.proteinDays)} />
            <Line label="Ortalama lif" value={f.avgFiber != null ? `${fmt(f.avgFiber, 0)} g` : none} extra={<>{f.avgFiber != null && <small className="muted"> · hedef {fiberT}</small>}{diff(f.avgFiber, fp.avgFiber, 0)}</>} />
            <Line label="Ortalama su" value={f.avgWater != null ? `${fmtNum(f.avgWater / 1000)} L` : none} extra={diff(f.avgWater != null ? f.avgWater / 1000 : null, fp.avgWater != null ? fp.avgWater / 1000 : null, 1, 'L')} />
          </Section>

          <Section title="Spor" empty={s.count === 0}>
            <Line label="Toplam süre" value={fmtDuration(s.seconds)} extra={diff(s.seconds / 60, sp.seconds / 60, 0, 'dk')} />
            <Line label="Aktivite" value={`${s.count}`} extra={diff(s.count, sp.count)} />
            <Line label="Koşu" value={`${fmt(s.runKm)} km`} extra={diff(s.runKm, sp.runKm, 1, 'km')} />
            {s.ctl != null && <Line label="Kondisyon · yorgunluk · form" value={`${fmt(s.ctl, 0)} · ${fmt(s.atl ?? 0, 0)} · ${signed(s.form ?? 0, 0)}`} />}
          </Section>

          <Section title="Çalışma" empty={st.blocks === 0}>
            <Line label="Net çalışma" value={fmtMin(st.netMin)} extra={diff(st.netMin, stp.netMin, 0, 'dk')} />
            <Line label="Kaybedilen" value={fmtMin(st.lostMin)} extra={diff(st.lostMin, stp.lostMin, 0, 'dk')} />
            <Line label="Blok" value={`${st.blocks}`} extra={diff(st.blocks, stp.blocks)} />
            <Line label="Farklı ders" value={`${st.courses}`} />
          </Section>

          <Section title="Okuma" empty={st.pages === 0}>
            <Line label="Okunan sayfa" value={st.pages.toLocaleString('tr-TR')} extra={diff(st.pages, stp.pages)} />
          </Section>

          <Section title="Uyku" empty={sl.nights === 0}>
            <Line label="Kayıtlı gece" value={`${sl.nights} / 7`} extra={diff(sl.nights, slp.nights)} />
            <Line label="Ortalama süre" value={sl.avgMin != null ? fmtMin(sl.avgMin) : none} extra={diff(sl.avgMin, slp.avgMin, 0, 'dk')} />
            <Line label="Ortalama yatış → kalkış" value={sl.avgBed != null && sl.avgWake != null ? `${fmtClock(sl.avgBed)} → ${fmtClock(sl.avgWake)}` : none} />
            <Line label="Düzenlilik" value={sl.spread != null ? `± ${fmt(sl.spread, 0)} dk` : none} extra={diff(sl.spread, slp.spread, 0, 'dk')} />
            <Line label="Ortalama dinçlik" value={sl.avgQuality != null ? fmt(sl.avgQuality) : none} />
          </Section>

          <Section title="Hedefler" empty={hb.filter((x) => x.planned > 0).length === 0}>
            {hb.filter((x) => x.planned > 0).map((x) => (
              <Line key={x.habit.id} label={x.habit.title} value={`${x.done} / ${x.planned} gün`} />
            ))}
          </Section>
        </div>
      )}
    </div>
  )
}
