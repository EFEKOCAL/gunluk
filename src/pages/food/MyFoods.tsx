import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase, type Food } from '../../supabase'
import { fmt } from '../../format'
import { fmtAmount } from '../../nutrition'
import { FOODS_KEY, useFoods } from '../../data/foods'
import { norm, unitName } from './foodData'
import FoodForm from './FoodForm'

// Form açık: var olan kendi besini (düzenle), herkese açık besin (kopyala ve düzenle) ya da 'yeni'.
type Open = Food | 'yeni' | null

export default function MyFoods() {
  const qc = useQueryClient()
  const foodsQ = useFoods()
  const foods = useMemo(() => foodsQ.data ?? [], [foodsQ.data])
  const ready = !foodsQ.isPending
  const [actionError, setActionError] = useState('')
  const error = actionError || foodsQ.error?.message || ''
  const [open, setOpen] = useState<Open>(null)
  const [q, setQ] = useState('')
  const refresh = () => qc.invalidateQueries({ queryKey: FOODS_KEY })

  const own = foods.filter((f) => f.user_id)
  const approxMatches = useMemo(() => {
    const nq = norm(q.trim())
    if (!nq) return []
    return foods.filter((f) => !f.user_id && norm(f.name).includes(nq)).slice(0, 20)
  }, [foods, q])

  async function remove(f: Food) {
    if (!confirm(`"${f.name}" silinsin mi? Geçmiş yemek kayıtların etkilenmez, çünkü değerleri kayıtlara kopyalanmıştır.`)) return
    const { error } = await supabase.from('foods').delete().eq('id', f.id)
    if (error) return setActionError('Silinemedi: ' + error.message)
    setActionError('')
    refresh()
  }

  const portionText = (f: Food) => f.portions.map((p) => `${unitName(p.ad)} ${fmtAmount(p.g)} ${f.unit}`).join(', ')
  const formKey = open && open !== 'yeni' ? open.id : 'yeni'

  return (
    <>
      <p><Link to="/yemek">‹ Yemek</Link></p>
      {error && <p className="error">{error}</p>}

      {open ? (
        <section className="card">
          <h2>{open === 'yeni' ? 'Yeni besin' : open.user_id ? 'Besini düzenle' : 'Kopyala ve düzenle'}</h2>
          <FoodForm
            key={formKey}
            food={open === 'yeni' ? undefined : open}
            onSaved={() => { setOpen(null); refresh() }}
            onCancel={() => setOpen(null)}
          />
        </section>
      ) : (
        <>
          <section className="card">
            <div className="meal-head">
              <h2>Besinlerim</h2>
              <button className="small" onClick={() => setOpen('yeni')}>+ Yeni</button>
            </div>
            {!ready ? (
              <p className="muted">Yükleniyor…</p>
            ) : (
              <ul className="list">
                {own.map((f) => (
                  <li key={f.id}>
                    <span>
                      <strong>{f.name}</strong>
                      <small className="muted"> · {fmt(f.kcal, 0)} kcal/100 {f.unit}</small>
                      {f.portions.length > 0 && <small className="muted"> · {portionText(f)}</small>}
                    </span>
                    <span className="actions">
                      <button className="small" onClick={() => setOpen(f)}>Düzenle</button>
                      <button className="small danger" onClick={() => remove(f)}>Sil</button>
                    </span>
                  </li>
                ))}
                {own.length === 0 && <li className="muted">Henüz kendi besinin yok.</li>}
              </ul>
            )}
          </section>

          <section className="card">
            <h2>Yaklaşık besin tablosu</h2>
            <input type="search" aria-label="Yaklaşık tabloda ara" placeholder="Ara, sonra kendi besinine kopyala" value={q} onChange={(e) => setQ(e.target.value)} />
            <ul className="list">
              {approxMatches.map((f) => (
                <li key={f.id}>
                  <span>
                    {f.name}
                    <small className="muted"> · {fmt(f.kcal, 0)} kcal/100 {f.unit}</small>
                  </span>
                  <button className="small" onClick={() => setOpen(f)}>Kopyala ve düzenle</button>
                </li>
              ))}
              {q.trim() && approxMatches.length === 0 && <li className="muted">Sonuç yok.</li>}
            </ul>
          </section>
        </>
      )}
    </>
  )
}
