import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { fmtNum, parseNum, toInput } from '../format'
import { useSelectedDate } from '../selectedDate'
import {
  habitRange, useAddHabit, useArchiveHabit, useAutoSources, useHabitLogs, useHabits, useUpdateHabit, type HabitInput,
} from '../data/habits'
import { consistency, targetAt, unitOf, valueOn, type Habit } from '../habits'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const DAY_LABELS = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz']
const DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7]

type Form = { title: string; kind: 'check' | 'amount'; source: Habit['source']; target: string; unit: string; cue: string; weekdays: number[]; step: string; max: string }
const EMPTY: Form = { title: '', kind: 'amount', source: 'manual', target: '', unit: '', cue: '', weekdays: ALL_DAYS, step: '', max: '' }

const TEMPLATES: { label: string; form: Partial<Form> }[] = [
  { label: 'Kitap okuma (10 sayfa, +2)', form: { title: 'Kitap okuma', kind: 'amount', source: 'reading', target: '10', step: '2' } },
  { label: 'Odak çalışma (60 dk, +10)', form: { title: 'Odak çalışma', kind: 'amount', source: 'focus', target: '60', step: '10' } },
  { label: 'Su (8 bardak)', form: { title: 'Su', kind: 'amount', source: 'manual', target: '8', unit: 'bardak' } },
]

const AUTO_UNIT = { manual: '', focus: 'dk', reading: 'sayfa' } as const

export default function Hedefler() {
  const { today } = useSelectedDate()
  const { logsFrom, autoFrom, to } = habitRange(today, today)
  const habitsQ = useHabits()
  const logsQ = useHabitLogs(logsFrom, to)
  const autoQ = useAutoSources(autoFrom, to)
  const add = useAddHabit()
  const update = useUpdateHabit()
  const archive = useArchiveHabit()

  const [form, setForm] = useState<Form>(EMPTY)
  const [editId, setEditId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const habits = habitsQ.data ?? []
  const logs = logsQ.data ?? []
  const set = (p: Partial<Form>) => setForm((f) => ({ ...f, ...p }))
  const isAuto = form.source !== 'manual'
  const editing = habits.find((h) => h.id === editId) ?? null

  function reset() {
    setForm(EMPTY)
    setEditId(null)
    setError('')
  }

  function startEdit(h: Habit) {
    setEditId(h.id)
    setError('')
    setForm({
      title: h.title, kind: h.kind, source: h.source, target: h.kind === 'amount' ? toInput(targetAt(h, today)) : '', unit: h.unit ?? '',
      cue: h.cue ?? '', weekdays: h.weekdays, step: toInput(h.step), max: toInput(h.max_target),
    })
    window.scrollTo({ top: 0 })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const title = form.title.trim()
    if (!title) return setError('Başlık boş olamaz.')
    if (form.weekdays.length === 0) return setError('En az bir gün seç.')
    const isAmount = form.kind === 'amount'
    const target = isAmount ? parseNum(form.target) : 1
    const step = isAmount ? parseNum(form.step) : null
    const max = isAmount ? parseNum(form.max) : null
    if (target == null || !(target > 0)) return setError('Başlangıç hedefi sıfırdan büyük bir sayı olmalı.')
    if (step != null && !(step > 0)) return setError('Artış adımı sıfırdan büyük bir sayı olmalı.')
    if (max != null && !(max >= target)) return setError('Tavan, hedefe eşit ya da ondan büyük olmalı.')
    const unit = isAmount ? (isAuto ? AUTO_UNIT[form.source] : form.unit.trim()) || null : null
    const common = { title, unit, cue: form.cue.trim() || null, weekdays: [...form.weekdays].sort(), step, max_target: max }
    setError('')
    const done = { onSuccess: reset, onError: (er: unknown) => setError('Kaydedilemedi: ' + msg(er)) }

    if (editing) {
      // Hedef değiştiyse bugünden başlayan yeni kayıt eklenir (geçmiş bozulmaz); bugün zaten eklenmişse o güncellenir.
      let levels = editing.levels
      if (target !== targetAt(editing, today)) {
        const last = levels[levels.length - 1]
        levels = last && last.from === today ? [...levels.slice(0, -1), { from: today, target }] : [...levels, { from: today, target }]
      }
      update.mutate({ id: editing.id, patch: { ...common, levels } }, done)
    } else {
      const input: HabitInput & { position: number } = {
        ...common, kind: form.kind, source: isAmount ? form.source : 'manual', levels: [{ from: today, target }], start_date: today,
        position: habits.reduce((m, h) => Math.max(m, h.position + 1), 0),
      }
      add.mutate(input, done)
    }
  }

  const loading = habitsQ.isPending || logsQ.isPending || autoQ.isPending
  const loadErr = habitsQ.error ?? logsQ.error ?? autoQ.error

  return (
    <>
      <p style={{ margin: '.25rem 0 .75rem' }}><Link to="/">← Gün</Link></p>
      <section className="card">
        <h1>Hedefler</h1>
        {habits.length > 3 && <p className="muted"><small>Aynı anda en fazla 2–3 yeni alışkanlık önerilir.</small></p>}

        {!editing && (
          <div className="ranges wrap">
            {TEMPLATES.map((t) => (
              <button key={t.label} type="button" onClick={() => setForm({ ...EMPTY, ...t.form, unit: t.form.unit ?? AUTO_UNIT[t.form.source ?? 'manual'] })}>{t.label}</button>
            ))}
          </div>
        )}

        <form className="form" onSubmit={submit}>
          <label>
            Başlık
            <input value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Kitap okuma" maxLength={80} />
          </label>
          <div className="row2">
            <label>
              Tür
              <select
                value={form.kind}
                disabled={Boolean(editing)}
                onChange={(e) => set(e.target.value === 'check' ? { kind: 'check', source: 'manual' } : { kind: 'amount' })}
              >
                <option value="amount">Miktar</option>
                <option value="check">Yapıldı-yapılmadı</option>
              </select>
            </label>
            {form.kind === 'amount' && (
              <label>
                Ölçüm
                <select
                  value={form.source}
                  disabled={Boolean(editing)}
                  onChange={(e) => { const s = e.target.value as Habit['source']; set({ source: s, unit: s === 'manual' ? '' : AUTO_UNIT[s] }) }}
                >
                  <option value="manual">Elle gir</option>
                  <option value="focus">Odak dakikası (otomatik)</option>
                  <option value="reading">Okunan sayfa (otomatik)</option>
                </select>
              </label>
            )}
          </div>
          {form.kind === 'amount' && (
            <>
              <div className="row2">
                <label>
                  Başlangıç hedefi
                  <input inputMode="decimal" value={form.target} onChange={(e) => set({ target: e.target.value })} placeholder="10" />
                </label>
                <label>
                  Birim
                  <input value={isAuto ? AUTO_UNIT[form.source] : form.unit} disabled={isAuto} onChange={(e) => set({ unit: e.target.value })} placeholder="sayfa" maxLength={20} />
                </label>
              </div>
              <p className="muted" style={{ margin: 0 }}><small>Küçük başla: kolayca yapabileceğin bir miktar seç (ör. 5–10 sayfa).</small></p>
            </>
          )}
          <label>
            Neyin ardından?
            <input value={form.cue} onChange={(e) => set({ cue: e.target.value })} placeholder="ör. Akşam yemeğinden sonra" maxLength={120} />
          </label>
          <p className="muted" style={{ margin: 0 }}><small>Her gün zaten yaptığın bir işin hemen ardına bağla.</small></p>
          <div>
            <span className="muted" style={{ fontSize: '.9rem' }}>Günler</span>
            <div className="ranges wrap" role="group" aria-label="Günler" style={{ margin: '.25rem 0 0' }}>
              {DAY_LABELS.map((l, i) => {
                const n = i + 1
                const on = form.weekdays.includes(n)
                return (
                  <button
                    key={n}
                    type="button"
                    className={on ? 'active' : undefined}
                    aria-label={DAY_NAMES[i]}
                    aria-pressed={on}
                    onClick={() => set({ weekdays: on ? form.weekdays.filter((d) => d !== n) : [...form.weekdays, n] })}
                  >
                    {l}
                  </button>
                )
              })}
            </div>
          </div>
          {form.kind === 'amount' && (
            <>
              <div className="row2">
                <label>
                  Artış adımı (isteğe bağlı)
                  <input inputMode="decimal" value={form.step} onChange={(e) => set({ step: e.target.value })} placeholder="ör. 2 sayfa" />
                </label>
                <label>
                  Tavan (isteğe bağlı)
                  <input inputMode="decimal" value={form.max} onChange={(e) => set({ max: e.target.value })} placeholder="ör. 30 sayfa" />
                </label>
              </div>
              <p className="muted" style={{ margin: 0 }}><small>Düzenli gittiğinde hedefi bu kadar artırmayı önerir; sen onaylarsın.</small></p>
            </>
          )}
          {error && <p className="error">{error}</p>}
          <div className="actions">
            <button className="primary" disabled={add.isPending || update.isPending}>{editing ? 'Kaydet' : 'Hedef ekle'}</button>
            {editing && <button type="button" onClick={reset}>Vazgeç</button>}
          </div>
        </form>
      </section>

      <section className="card">
        <h2>Mevcut hedefler</h2>
        {loading ? (
          <p className="muted">Yükleniyor…</p>
        ) : loadErr ? (
          <>
            <p className="error">{msg(loadErr)}</p>
            <button onClick={() => { habitsQ.refetch(); logsQ.refetch(); autoQ.refetch() }}>Tekrar dene</button>
          </>
        ) : habits.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>Henüz hedef yok.</p>
        ) : (
          <ul className="list habit-list">
            {habits.map((h) => {
              const c = consistency(h, today, (d) => valueOn(h, d, logs, autoQ.auto))
              const cur = targetAt(h, today)
              return (
                <li key={h.id}>
                  <div className="habit-main">
                    <strong>{h.title}</strong>
                    <small className="muted">
                      {h.kind === 'amount' ? `Hedef ${fmtNum(cur)} ${unitOf(h)}`.trim() : 'Yapıldı-yapılmadı'}
                      {h.kind === 'amount' && h.max_target != null && cur >= h.max_target && ' · koruma'}
                      {h.cue && ` · ${h.cue}`}
                    </small>
                    <span className="dots" role="img" aria-label={c.scheduled === 0 ? 'Son 14 gün: yeni hedef' : `Son 14 gün: ${c.done}/${c.scheduled} gün`}>
                      {c.days.map((d) => <i key={d.date} aria-hidden="true" title={d.date} className={`dot${!d.scheduled ? ' off' : d.done ? ' done' : ''}`} />)}
                      <small className="muted">{c.scheduled === 0 ? 'yeni' : `${c.done}/${c.scheduled} gün`}</small>
                    </span>
                  </div>
                  <div className="actions">
                    <button className="small" onClick={() => startEdit(h)}>Düzenle</button>
                    <button
                      className="small"
                      disabled={archive.isPending}
                      onClick={() => { if (confirm(`"${h.title}" arşivlensin mi? Gün sayfasından kalkar.`)) archive.mutate(h.id, { onError: (e) => setError(msg(e)) }) }}
                    >
                      Arşivle
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <p className="muted"><small>
        Bilimsel dayanak: Yeni bir alışkanlığın otomatikleşmesi ortalama 66 gün sürüyor (18–254 gün; Lally ve ark., 2010) ve tek bir günü kaçırmak bu süreci bozmuyor. ‘X’ten sonra Y’yi yapacağım’ biçiminde, zaten yaptığın bir işe bağlanan planlar hedefe ulaşmayı belirgin artırıyor (Gollwitzer ve Sheeran, 2006). Küçük başlayıp düzenli gittikçe kademeli artırmak (kademeli görev; Michie ve ark., 2013) en sürdürülebilir yol; artışı uygulama önerir, sen onaylarsın. İlerlemeyi izlemek tek başına başarıyı artırıyor (Harkin ve ark., 2016); bu yüzden seri sayacı yerine son 14 günün tutarlılığı gösteriliyor.
      </small></p>
    </>
  )
}
