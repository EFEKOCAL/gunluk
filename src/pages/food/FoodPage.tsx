import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase, type Food, type MealEntry } from '../../supabase'
import { addDays, formatDate, parseDate, toDateStr, todayStr } from '../../date'
import { computeTrend, trendAt } from '../../trend'
import { fmt, parseNum, toInput } from '../../format'
import { fmtAmount, measuredExpenditure, targetsFor, type Measurement } from '../../nutrition'
import { loadProfile, type Profile } from '../../profile'
import Progress from '../../Progress'
import AddPanel from './AddPanel'
import { ENTRY_COLS, MAX_MEAL, loadFoods, loadFreq, loadIntakeDays, mealLabel, rowToEntry, type LastAmount } from './foodData'

const k0 = (n: number) => fmt(n, 0)
const sum = (rows: MealEntry[], key: 'kcal' | 'protein' | 'carb' | 'fat') => rows.reduce((s, r) => s + r[key], 0)
const round2 = (n: number) => Math.round(n * 100) / 100

// ?tarih=YYYY-AA-GG doğrulanmış okunur (Vucut.tsx ile aynı kural).
function validDate(s: string | null): string | undefined {
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) && toDateStr(parseDate(s)) === s ? s : undefined
}

export default function FoodPage() {
  const [params] = useSearchParams()
  const [date, setDate] = useState(() => validDate(params.get('tarih')) ?? todayStr())
  const dateRef = useRef(date) // güncel tarih; yükleme her zaman buna göre çalışır (eski kapanışlar yanlış güne yüklemesin)
  const [entries, setEntries] = useState<MealEntry[]>([])
  const [yesterday, setYesterday] = useState<MealEntry[]>([])
  const [ana, setAna] = useState<number | null>(null)
  const [measure, setMeasure] = useState<Measurement>(() => measuredExpenditure([], [], todayStr()))
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileReady, setProfileReady] = useState(false)
  const [foods, setFoods] = useState<Food[]>([])
  const [freq, setFreq] = useState<Map<string, number>>(new Map())
  const [last, setLast] = useState<Map<string, LastAmount>>(new Map())
  const [foodsError, setFoodsError] = useState('')
  const [adding, setAdding] = useState<number | null>(null) // ekleme paneli açık öğün numarası (henüz kaydı olmayabilir)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [loadedDate, setLoadedDate] = useState<string | null>(null)
  const [copying, setCopying] = useState(false)
  const copyingRef = useRef(false)
  const reqId = useRef(0) // yalnızca son yükleme isteğinin yanıtı yazılır

  const load = useCallback(async () => {
    const id = ++reqId.current
    const d = dateRef.current
    const [e, y, w, intake] = await Promise.all([
      supabase.from('meal_entries').select(ENTRY_COLS).eq('date', d).order('created_at', { ascending: true }),
      supabase.from('meal_entries').select(ENTRY_COLS).eq('date', addDays(d, -1)).order('created_at', { ascending: true }),
      supabase.from('weights').select('date,kg').lte('date', d).order('date', { ascending: true }),
      loadIntakeDays(addDays(d, -28), addDays(d, -1)),
    ])
    if (reqId.current !== id) return // daha yeni bir istek başladı, eski yanıtı at
    const err = e.error ?? y.error ?? w.error
    if (err) return setLoadError('Yüklenemedi: ' + err.message)
    if (intake.error) return setLoadError(intake.error)
    setLoadError('')
    setEntries((e.data ?? []).map(rowToEntry))
    setYesterday((y.data ?? []).map(rowToEntry))
    const tr = computeTrend((w.data ?? []).map((r) => ({ date: r.date, kg: Number(r.kg) })))
    setAna(trendAt(tr, d))
    setMeasure(measuredExpenditure(intake.days, tr, d))
    setEditingId(null)
    setLoadedDate(d)
  }, [])

  useEffect(() => {
    load()
  }, [date, load])

  useEffect(() => {
    let cancelled = false
    loadProfile().then((r) => {
      if (cancelled) return
      setProfile(r.profile)
      setProfileReady(true)
    })
    // Besinler sayfa açılışında bir kez çekilir; arama istemcide yapılır.
    Promise.all([loadFoods(), loadFreq()]).then(([f, q]) => {
      if (cancelled) return
      setFoods(f.foods)
      setFreq(q.freq)
      setLast(q.last)
      setFoodsError(f.error || q.error)
    })
    return () => {
      cancelled = true
    }
  }, [])

  function changeDate(d: string) {
    dateRef.current = d
    setDate(d)
    setAdding(null)
    setEditingId(null)
    setError('')
    setLoadError('')
  }

  async function remove(en: MealEntry) {
    if (!confirm(`"${en.name}" silinsin mi?`)) return
    const { error } = await supabase.from('meal_entries').delete().eq('id', en.id)
    if (error) return setError('Silinemedi: ' + error.message)
    load()
  }

  // Dünün kalemlerini bu güne aynı öğün numaralarıyla kopyalar (değerler aynen). meal verilirse yalnızca o öğün.
  async function copyYesterday(meal?: number) {
    if (copyingRef.current) return
    const src = yesterday.filter((r) => meal == null || r.meal === meal)
    if (src.length === 0) return
    copyingRef.current = true
    setCopying(true)
    const rows = src.map((r) => {
      const { id: _id, ...rest } = r
      return { ...rest, date }
    })
    const ins = await supabase.from('meal_entries').insert(rows)
    copyingRef.current = false
    setCopying(false)
    if (ins.error) return setError('Kopyalanamadı: ' + ins.error.message)
    setError('')
    setAdding(null)
    load()
  }

  const ready = loadedDate === date && !loadError
  const shown = ready ? entries : [] // eski günün toplamları gösterilmesin
  const t = targetsFor(profile, ana, measure)
  const kcal = sum(shown, 'kcal')
  const protein = sum(shown, 'protein')
  const approxKcal = shown.filter((e) => e.approx).reduce((s, e) => s + e.kcal, 0)

  // Öğünler: kaydı olan numaralar (+ açık olan yeni numara).
  const nums = [...new Set([...entries.map((e) => e.meal), ...(adding != null ? [adding] : [])])].sort((a, b) => a - b)
  const addingNew = adding != null && !entries.some((e) => e.meal === adding)
  const nextNum = nums.length ? nums[nums.length - 1] + 1 : 1

  return (
    <>
      <div className="datebar">
        <button onClick={() => changeDate(addDays(date, -1))} aria-label="Önceki gün">‹</button>
        <input type="date" value={date} onChange={(e) => e.target.value && changeDate(e.target.value)} />
        <button onClick={() => changeDate(addDays(date, 1))} aria-label="Sonraki gün">›</button>
      </div>
      <p className="muted center">{formatDate(date, true)}</p>
      {error && <p className="error">{error}</p>}
      {foodsError && <p className="error">{foodsError}</p>}

      <section className="card">
        <h2>Günlük özet</h2>
        {loadError ? (
          <>
            <p className="error">{loadError}</p>
            <button onClick={load}>Tekrar dene</button>
          </>
        ) : !ready || !profileReady ? (
          <p className="muted">Yükleniyor…</p>
        ) : (
          <>
            <p className="big">
              {k0(kcal)}
              {t.kcal != null && <small className="muted"> / {k0(t.kcal)} kcal</small>}
              {t.kcal == null && <small className="muted"> kcal</small>}
            </p>
            {t.kcal != null ? (
              <Progress value={kcal} target={t.kcal} label="Kalori" />
            ) : (
              !t.measure.ready && <p className="muted"><small>Keşif dönemi: {t.measure.logged}/{t.measure.needLogged} gün · {t.measure.weighIns}/{t.measure.needWeighIns} tartı</small></p>
            )}
            {t.kcal != null && kcal > t.kcal && <p className="error"><small>+{k0(kcal - t.kcal)} kcal fazla</small></p>}
            <p className="stat-line">Protein {k0(protein)}{t.protein != null && ` / ${k0(t.protein)}`} g</p>
            <Progress value={protein} target={t.protein} label="Protein" />
            <p className="muted"><small>Karbonhidrat {fmt(sum(shown, 'carb'), 0)} g · Yağ {fmt(sum(shown, 'fat'), 0)} g</small></p>
            {approxKcal > 0 && <p className="muted"><small>~{k0(approxKcal)} kcal yaklaşık değerlerden</small></p>}
          </>
        )}
      </section>

      {ready && nums.map((n) => {
        const rows = entries.filter((e) => e.meal === n)
        const yRows = yesterday.filter((r) => r.meal === n)
        return (
          <section className="card" key={n}>
            <div className="meal-head">
              <h2>{mealLabel(n)}</h2>
              <span className="muted">{k0(sum(rows, 'kcal'))} kcal</span>
            </div>
            <ul className="list">
              {rows.map((en) => (
                <li key={en.id}>
                  {editingId === en.id ? (
                    <EntryEdit entry={en} onDone={(changed) => { setEditingId(null); if (changed) load() }} />
                  ) : (
                    <>
                      <button className="linkrow" aria-label={`${en.name} düzenle`} onClick={() => setEditingId(en.id)}>
                        <span>
                          {en.name}
                          {en.amount != null && <small className="muted"> · {fmtAmount(en.amount)} {en.unit_label}</small>}
                          <small className="muted"> · {en.approx && '~'}{k0(en.kcal)} kcal</small>
                        </span>
                      </button>
                      <button className="small danger" onClick={() => remove(en)} aria-label={`${en.name} sil`}>Sil</button>
                    </>
                  )}
                </li>
              ))}
              {rows.length === 0 && <li className="muted">Henüz kayıt yok.</li>}
            </ul>
            {adding === n && rows.length === 0 && yRows.length > 0 && (
              <button onClick={() => copyYesterday(n)} disabled={copying}>
                Dünün {n}. öğününü kopyala ({yRows.length} kalem · {k0(sum(yRows, 'kcal'))} kcal)
              </button>
            )}
            {adding === n ? (
              <AddPanel
                meal={n}
                date={date}
                foods={foods}
                freq={freq}
                last={last}
                onAdded={() => { setAdding(null); load() }}
                onClose={() => setAdding(null)}
                onFoodSaved={(f) => setFoods([...foods, f])}
              />
            ) : (
              <button onClick={() => setAdding(n)}>+ Ekle</button>
            )}
          </section>
        )
      })}

      {ready && (
        <div className="row2">
          <button onClick={() => setAdding(nextNum)} disabled={addingNew || nextNum > MAX_MEAL}>+ Öğün ekle</button>
          {entries.length === 0 && yesterday.length > 0 && (
            <button onClick={() => copyYesterday()} disabled={copying}>Dünün tamamını kopyala</button>
          )}
        </div>
      )}

      <p className="center"><Link to="/yemek/besinler">Besinlerim</Link></p>
    </>
  )
}

// Kalemin miktarını (ya da elle girilmiş kaloriyi) düzenler. Değerler orantılı ölçeklenir; besin tablosuna bakılmaz.
function EntryEdit({ entry, onDone }: { entry: MealEntry; onDone: (changed: boolean) => void }) {
  const manual = entry.amount == null || entry.amount <= 0
  const [a, setA] = useState(toInput(manual ? entry.kcal : entry.amount))
  const [p, setP] = useState(toInput(entry.protein))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const parsed = parseNum(a)
    const v = parsed != null && !Number.isNaN(parsed) ? (manual ? parsed : round2(parsed)) : null
    let patch: Record<string, number>
    if (manual) {
      const pv = parseNum(p) ?? 0
      if (v == null || !(v >= 0 && v <= 9999)) return setError('Kalori 0 ile 9999 arasında olmalı.')
      if (!(pv >= 0 && pv <= 999)) return setError('Protein 0 ile 999 arasında olmalı.')
      patch = { kcal: v, protein: pv }
    } else {
      if (v == null || !(v > 0 && v <= 100000)) return setError('Geçerli bir miktar gir.')
      const f = v / entry.amount!
      const r = (n: number) => Math.round(n * f * 10) / 10
      patch = { amount: v, grams: r(entry.grams ?? 0), kcal: r(entry.kcal), protein: r(entry.protein), carb: r(entry.carb), fat: r(entry.fat) }
      if (patch.grams > 99999 || patch.kcal > 99999) return setError('Miktar çok büyük.')
    }
    setBusy(true)
    setError('')
    const { error } = await supabase.from('meal_entries').update(patch).eq('id', entry.id)
    setBusy(false)
    if (error) return setError('Kaydedilemedi: ' + error.message)
    onDone(true)
  }

  return (
    <form className="form entry-edit" onSubmit={submit}>
      <strong>{entry.name}</strong>
      <div className="row2">
        <label>{manual ? 'Kalori (kcal)' : `Miktar (${entry.unit_label})`}
          <input inputMode="decimal" autoFocus value={a} onChange={(e) => setA(e.target.value)} />
        </label>
        {manual && (
          <label>Protein (g)
            <input inputMode="decimal" value={p} onChange={(e) => setP(e.target.value)} />
          </label>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="row2">
        <button type="button" onClick={() => onDone(false)}>Vazgeç</button>
        <button className="primary" disabled={busy}>Kaydet</button>
      </div>
    </form>
  )
}
