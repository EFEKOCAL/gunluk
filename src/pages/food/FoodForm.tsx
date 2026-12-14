import { useState, type FormEvent } from 'react'
import { supabase, type Food } from '../../supabase'
import { parseNum, toInput } from '../../format'
import { rowToFood } from './foodData'

const COLS = 'id,user_id,name,unit,kcal,protein,carb,fat,fiber,portions,approx,source'

// Besin formu. food verilirse: kendi besini ise güncellenir; herkese açık ise kopya olarak yeni besin eklenir.
export default function FoodForm({ food, onSaved, onCancel }: { food?: Food; onSaved: (f: Food) => void; onCancel: () => void }) {
  const editing = Boolean(food && food.user_id)
  const [name, setName] = useState(food?.name ?? '')
  const [unit, setUnit] = useState<'g' | 'ml'>(food?.unit ?? 'g')
  const [kcal, setKcal] = useState(toInput(food?.kcal))
  const [protein, setProtein] = useState(toInput(food?.protein))
  const [carb, setCarb] = useState(toInput(food?.carb))
  const [fat, setFat] = useState(toInput(food?.fat))
  const [fiber, setFiber] = useState(toInput(food?.fiber))
  const [portions, setPortions] = useState((food?.portions ?? []).map((p) => ({ ad: p.ad, g: toInput(p.g) })))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const setPortion = (i: number, patch: Partial<{ ad: string; g: string }>) =>
    setPortions(portions.map((p, j) => (j === i ? { ...p, ...patch } : p)))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const n = name.trim()
    if (!n) return setError('Ad boş olamaz.')
    const k = parseNum(kcal)
    if (k == null || !(k >= 0 && k <= 950)) return setError('Kalori 0 ile 950 arasında olmalı (100 ' + unit + ' başına).')
    const macros = [protein, carb, fat].map((s) => parseNum(s) ?? 0)
    if (macros.some((v) => !(v >= 0 && v <= 100))) return setError('Protein, karbonhidrat ve yağ 0 ile 100 arasında olmalı.')
    const fb = parseNum(fiber) // boş = bilinmiyor (null)
    if (fb != null && !(fb >= 0 && fb <= 100)) return setError('Lif 0 ile 100 arasında olmalı.')
    const ps = []
    for (const p of portions) {
      const ad = p.ad.trim()
      const g = parseNum(p.g)
      if (!ad && g == null) continue // boş satır
      if (!ad || g == null || !(g > 0 && g <= 5000)) return setError(`Porsiyon için ad ve 0 ile 5000 arası ${unit} gir.`)
      ps.push({ ad, g })
    }
    const rec = { name: n, unit, kcal: k, protein: macros[0], carb: macros[1], fat: macros[2], fiber: fb, portions: ps }
    setBusy(true)
    setError('')
    const res = editing
      ? await supabase.from('foods').update(rec).eq('id', food!.id).select(COLS).single()
      : await supabase.from('foods').insert({ ...rec, approx: false }).select(COLS).single()
    setBusy(false)
    if (res.error) {
      return setError(res.error.code === '23505' ? 'Bu adla bir besinin zaten var.' : 'Kaydedilemedi: ' + res.error.message)
    }
    onSaved(rowToFood(res.data))
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>Lakap / ad
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="bimyulaf" autoFocus />
      </label>
      <label>Birim
        <select value={unit} onChange={(e) => setUnit(e.target.value as 'g' | 'ml')}>
          <option value="g">Gram (g)</option>
          <option value="ml">Mililitre (ml)</option>
        </select>
      </label>
      <p className="muted"><small>Aşağıdaki değerler 100 {unit} başınadır (etiketteki gibi).</small></p>
      <div className="row2">
        <label>Kalori (kcal)
          <input inputMode="decimal" value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="380" />
        </label>
        <label>Protein (g)
          <input inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} placeholder="0" />
        </label>
        <label>Karbonhidrat (g)
          <input inputMode="decimal" value={carb} onChange={(e) => setCarb(e.target.value)} placeholder="0" />
        </label>
        <label>Yağ (g)
          <input inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} placeholder="0" />
        </label>
        <label>Lif (g, isteğe bağlı)
          <input inputMode="decimal" value={fiber} onChange={(e) => setFiber(e.target.value)} />
        </label>
      </div>
      <fieldset className="portions">
        <legend>Porsiyonlar (isteğe bağlı)</legend>
        {portions.map((p, i) => (
          <div className="portion-row" key={i}>
            <input aria-label="Porsiyon adı" placeholder="adet" value={p.ad} onChange={(e) => setPortion(i, { ad: e.target.value })} />
            <input aria-label={`Porsiyon miktarı (${unit})`} inputMode="decimal" placeholder={unit} value={p.g} onChange={(e) => setPortion(i, { g: e.target.value })} />
            <button type="button" className="small danger" aria-label="Porsiyonu kaldır" onClick={() => setPortions(portions.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className="small" onClick={() => setPortions([...portions, { ad: '', g: '' }])}>+ Porsiyon ekle</button>
      </fieldset>
      {error && <p className="error">{error}</p>}
      <div className="row2">
        <button type="button" onClick={onCancel}>Vazgeç</button>
        <button className="primary" disabled={busy}>Kaydet</button>
      </div>
    </form>
  )
}
