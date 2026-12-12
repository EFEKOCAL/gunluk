import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { supabase, type Food } from '../../supabase'
import { fmt, parseNum, toInput } from '../../format'
import { entryValues, fmtAmount } from '../../nutrition'
import { mealLabel, norm, unitOptions, type LastAmount } from './foodData'
import FoodForm from './FoodForm'

type Mode = { kind: 'search' } | { kind: 'amount'; food: Food } | { kind: 'new' } | { kind: 'manual' }

const MAX_RESULTS = 20

type Props = {
  meal: number
  date: string
  foods: Food[]
  freq: Map<string, number>
  last: Map<string, LastAmount>
  onAdded: () => void
  onClose: () => void
  onFoodSaved: (f: Food) => void
}

export default function AddPanel({ meal, date, foods, freq, last, onAdded, onClose, onFoodSaved }: Props) {
  const [mode, setMode] = useState<Mode>({ kind: 'search' })
  const label = mealLabel(meal)
  // Besin adlarının normalize hâli besin listesi değişmedikçe bir kez hesaplanır (her tuş vuruşunda değil).
  const keyed = useMemo(() => foods.map((f) => ({ f, n: norm(f.name) })), [foods])

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose()
  }

  return (
    <section className="addpanel" aria-label={`${label}: yemek ekle`} onKeyDown={onKeyDown}>
      <div className="addpanel-head">
        <strong>{label}: ekle</strong>
        <button type="button" className="small" onClick={onClose}>Kapat</button>
      </div>
      {mode.kind === 'search' && (
        <SearchStep keyed={keyed} empty={foods.length === 0} freq={freq} onPick={(food) => setMode({ kind: 'amount', food })} onNew={() => setMode({ kind: 'new' })} onManual={() => setMode({ kind: 'manual' })} />
      )}
      {mode.kind === 'amount' && (
        <AmountStep key={mode.food.id} food={mode.food} last={last.get(mode.food.id)} meal={meal} date={date} onBack={() => setMode({ kind: 'search' })} onAdded={onAdded} />
      )}
      {mode.kind === 'new' && (
        <>
          <h3>Yeni besin</h3>
          <FoodForm
            onSaved={(f) => {
              onFoodSaved(f)
              setMode({ kind: 'amount', food: f })
            }}
            onCancel={() => setMode({ kind: 'search' })}
          />
        </>
      )}
      {mode.kind === 'manual' && <ManualStep meal={meal} date={date} onBack={() => setMode({ kind: 'search' })} onAdded={onAdded} />}
    </section>
  )
}

type Keyed = { f: Food; n: string }

function SearchStep({ keyed, empty, freq, onPick, onNew, onManual }: {
  keyed: Keyed[]
  empty: boolean
  freq: Map<string, number>
  onPick: (f: Food) => void
  onNew: () => void
  onManual: () => void
}) {
  const [q, setQ] = useState('')

  const results = useMemo(() => {
    const nq = norm(q.trim())
    const matched = nq ? keyed.filter((x) => x.n.includes(nq)) : keyed
    // Önce kendi besinleri; kendi içinde baştan eşleşen, sonra kullanım sıklığı, sonra ad.
    const rank = (x: Keyed) => (x.n.startsWith(nq) ? 0 : 1)
    const cmp = (a: Keyed, b: Keyed) =>
      rank(a) - rank(b) || (freq.get(b.f.id) ?? 0) - (freq.get(a.f.id) ?? 0) || a.f.name.localeCompare(b.f.name, 'tr')
    const own = matched.filter((x) => x.f.user_id).sort(cmp)
    const approx = matched.filter((x) => !x.f.user_id).sort(cmp)
    return [...own, ...approx].slice(0, MAX_RESULTS).map((x) => x.f)
  }, [q, keyed, freq])

  return (
    <>
      <input
        type="search"
        autoFocus
        aria-label="Besin ara"
        placeholder="Besin ara (ör. bim, osm)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="list">
        {results.map((f) => (
          <li key={f.id}>
            <button type="button" className="linkrow" onClick={() => onPick(f)}>
              <span>{f.name}{!f.user_id && <small className="muted"> · yaklaşık</small>}</span>
              <small className="muted">{fmt(f.kcal, 0)} kcal/100 {f.unit}</small>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="muted">{empty ? 'Henüz besin yok.' : 'Sonuç yok.'}</li>}
      </ul>
      <div className="row2">
        <button type="button" onClick={onNew}>Yeni besin ekle</button>
        <button type="button" onClick={onManual}>Sadece kalori gir</button>
      </div>
    </>
  )
}

function AmountStep({ food, last, meal, date, onBack, onAdded }: { food: Food; last?: LastAmount; meal: number; date: string; onBack: () => void; onAdded: () => void }) {
  const opts = unitOptions(food)
  // Başlangıç: o besin için en son girilen miktar; yoksa ilk porsiyondan 1, porsiyon yoksa 100 g/ml.
  const lastIdx = last ? opts.findIndex((o) => o.unitLabel === last.unit_label) : -1
  const [amount, setAmount] = useState(lastIdx >= 0 ? toInput(last!.amount) : opts.length > 1 ? '1' : '100')
  const [optIdx, setOptIdx] = useState(lastIdx >= 0 ? lastIdx : opts.length > 1 ? 1 : 0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const opt = opts[optIdx]
  const parsed = parseNum(amount)
  const a = parsed != null && !Number.isNaN(parsed) ? Math.round(parsed * 100) / 100 : null // 2 ondalık
  const valid = a != null && a > 0 && a <= 100000 && a * opt.per <= 99999
  const grams = valid ? Math.round(a * opt.per * 10) / 10 : null
  const v = grams != null ? entryValues(food, grams) : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!valid || grams == null || !v) return setError('Geçerli bir miktar gir.')
    setBusy(true)
    setError('')
    const { error } = await supabase.from('meal_entries').insert({
      date, meal, food_id: food.id, name: food.name, amount: a, unit_label: opt.unitLabel, grams, ...v, approx: food.approx,
    })
    setBusy(false)
    if (error) return setError('Eklenemedi: ' + error.message)
    onAdded()
  }

  return (
    <form className="form" onSubmit={submit}>
      <p><strong>{food.name}</strong>{food.approx && <small className="muted"> · yaklaşık değer</small>}</p>
      <div className="row2">
        <label>Miktar
          <input inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="60" />
        </label>
        <label>Birim
          <select value={optIdx} onChange={(e) => setOptIdx(Number(e.target.value))}>
            {opts.map((o, i) => <option key={o.label} value={i}>{o.label}</option>)}
          </select>
        </label>
      </div>
      <p className="muted" aria-live="polite">
        {v ? `${fmt(v.kcal, 0)} kcal · P ${fmtAmount(v.protein)} · K ${fmtAmount(v.carb)} · Y ${fmtAmount(v.fat)}` : 'Miktarı gir'}
      </p>
      {error && <p className="error">{error}</p>}
      <div className="row2">
        <button type="button" onClick={onBack}>Geri</button>
        <button className="primary" disabled={busy || !valid}>Ekle</button>
      </div>
    </form>
  )
}

function ManualStep({ meal, date, onBack, onAdded }: { meal: number; date: string; onBack: () => void; onAdded: () => void }) {
  const [name, setName] = useState('')
  const [kcal, setKcal] = useState('')
  const [protein, setProtein] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const n = name.trim()
    const k = parseNum(kcal)
    const p = parseNum(protein) ?? 0
    if (!n) return setError('Ad boş olamaz.')
    if (k == null || !(k >= 0 && k <= 9999)) return setError('Kalori 0 ile 9999 arasında olmalı.')
    if (!(p >= 0 && p <= 999)) return setError('Protein 0 ile 999 arasında olmalı.')
    setBusy(true)
    setError('')
    const { error } = await supabase.from('meal_entries').insert({
      date, meal, food_id: null, name: n, amount: null, unit_label: null, grams: null, kcal: k, protein: p, carb: 0, fat: 0, approx: true,
    })
    setBusy(false)
    if (error) return setError('Eklenemedi: ' + error.message)
    onAdded()
  }

  return (
    <form className="form" onSubmit={submit}>
      <p className="muted"><small>Listede olmayan, tahmini yiyecekler için. Yaklaşık sayılır.</small></p>
      <label>Ad
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Dışarıda yemek" />
      </label>
      <div className="row2">
        <label>Kalori (kcal)
          <input inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="600" />
        </label>
        <label>Protein (g, isteğe bağlı)
          <input inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="row2">
        <button type="button" onClick={onBack}>Geri</button>
        <button className="primary" disabled={busy}>Ekle</button>
      </div>
    </form>
  )
}
