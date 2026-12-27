import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase, type Food, type MealEntry } from '../../supabase'
import { addDays, parseDate, todayStr } from '../../date'
import { computeTrend, trendAt } from '../../trend'
import { fmt, parseNum, toInput } from '../../format'
import { BREAK_DAYS, breakSuggestion, fiberTarget, fiberTotals, fmtAmount, measuredExpenditure, targetsFor, weeklyRateFromGoal } from '../../nutrition'
import Progress from '../../Progress'
import DateBar from '../../components/DateBar'
import { useSelectedDate } from '../../selectedDate'
import { PROFILE_KEY, useProfile } from '../../data/profile'
import { useWeightWindow } from '../../data/weights'
import { INTAKE_KEY, useDayIncomplete, useIntake } from '../../data/intake'
import { FOODS_KEY, USAGE_KEY, useFoodUsage, useFoods } from '../../data/foods'
import { DAY_KEY } from '../../data/day'
import { TEMPLATES_KEY, useTemplates, type MealTemplate } from '../../data/templates'
import WaterCard from '../../components/WaterCard'
import { YediGunYemek } from '../../components/YediGun'
import { useGenis } from '../../genis'
import Ikon from '../../components/Ikon'
import AddPanel from './AddPanel'
import TemplateNameForm from './TemplateNameForm'
import { useOgunSirala } from './ogunSirala'
import { ENTRY_COLS, MAX_MEAL, mealLabel, rowToEntry, type LastAmount, unitName } from './foodData'

const k0 = (n: number) => fmt(n, 0)
const sum = (rows: MealEntry[], key: 'kcal' | 'protein' | 'carb' | 'fat') => rows.reduce((s, r) => s + r[key], 0)
const round2 = (n: number) => Math.round(n * 100) / 100

// Kalem satırının alt yazısı: miktar ve besin değerleri. Elle girilen kalemde karbonhidrat ve yağ sorulmaz; 0 ise bilinmiyor demektir, yazılmaz.
function entryDetail(en: MealEntry) {
  const known = en.amount != null || en.carb > 0 || en.fat > 0
  return [
    en.amount != null && `${fmtAmount(en.amount)} ${unitName(en.unit_label)}`,
    known && `Karb ${k0(en.carb)} g`,
    `Protein ${k0(en.protein)} g`,
    known && `Yağ ${k0(en.fat)} g`,
  ].filter((x) => x !== false).map((x) => x.replace(/ /g, '\u00a0')).join(' · ') // değer ile birimi satır sonunda ayrılmasın
}

const BREAK_HIDE_KEY = 'molaOnerisiGizli' // "Şimdi değil": bu tarihe kadar gizli

const NO_FOODS: Food[] = []
const NO_FREQ = new Map<string, number>()
const NO_TEMPLATES: MealTemplate[] = []
const NO_LAST = new Map<string, LastAmount>()

export default function FoodPage() {
  const qc = useQueryClient()
  const { date } = useSelectedDate()
  const genis = useGenis()
  const [params, setParams] = useSearchParams()
  const [entries, setEntries] = useState<MealEntry[]>([])
  const [yesterday, setYesterday] = useState<MealEntry[]>([])
  const profileQ = useProfile()
  const wQ = useWeightWindow(date) // trend için seçili tarihten geriye 120 gün (data/weights.ts)
  const intakeQ = useIntake(addDays(date, -28), addDays(date, -1))
  const flagQ = useDayIncomplete(date)
  const foodsQ = useFoods()
  const usageQ = useFoodUsage()
  const templatesQ = useTemplates()
  const profile = profileQ.data ?? null
  const foods = foodsQ.data ?? NO_FOODS
  const freq = usageQ.data?.freq ?? NO_FREQ
  const last = usageQ.data?.last ?? NO_LAST
  const foodsError = foodsQ.error?.message || usageQ.error?.message || ''
  const [adding, setAdding] = useState<number | null>(null) // ekleme paneli açık öğün numarası (henüz kaydı olmayabilir)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [savingMeal, setSavingMeal] = useState<number | null>(null) // "Şablon olarak kaydet" satır içi formu açık öğün
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [loadedDate, setLoadedDate] = useState<string | null>(null)
  const [copying, setCopying] = useState(false)
  const copyingRef = useRef(false)
  const reqId = useRef(0) // yalnızca son yükleme isteğinin yanıtı yazılır
  const [seenDate, setSeenDate] = useState(date)
  if (seenDate !== date) { // gün değişince açık paneller ve hatalar sıfırlanır
    setSeenDate(date)
    setAdding(null)
    setEditingId(null)
    setSavingMeal(null)
    setError('')
    setLoadError('')
  }

  const dateRef = useRef(date) // güncel gün; yazma sonrası eski kapanışlardan gelen yükleme yanlış güne yazmasın
  dateRef.current = date

  const load = useCallback(async () => {
    const id = ++reqId.current
    const d = dateRef.current
    const [e, y] = await Promise.all([
      supabase.from('meal_entries').select(ENTRY_COLS).eq('date', d).order('created_at', { ascending: true }),
      supabase.from('meal_entries').select(ENTRY_COLS).eq('date', addDays(d, -1)).order('created_at', { ascending: true }),
    ])
    if (reqId.current !== id || dateRef.current !== d) return // daha yeni istek ya da gün değişti: eski yanıtı at
    const err = e.error ?? y.error
    if (err) return setLoadError('Yüklenemedi: ' + err.message)
    setLoadError('')
    setEntries((e.data ?? []).map(rowToEntry))
    setYesterday((y.data ?? []).map(rowToEntry))
    setEditingId(null)
    setLoadedDate(d)
  }, [])

  useEffect(() => {
    load()
  }, [date, load])

  // Kayıt eklendi/değişti/silindi: bu sayfayı ve ona bağlı ortak önbellekleri (günlük alım, kullanım, Gün özeti) yenile.
  const afterWrite = useCallback(() => {
    load()
    qc.invalidateQueries({ queryKey: INTAKE_KEY })
    qc.invalidateQueries({ queryKey: USAGE_KEY })
    qc.invalidateQueries({ queryKey: DAY_KEY })
  }, [load, qc])

  // Gün sayfasından gelen ?ekle=1: boş günde 1. öğünün ekleme paneli açılır, parametre silinir.
  const entriesEmpty = loadedDate === date && entries.length === 0
  useEffect(() => {
    if (!params.has('ekle') || loadedDate !== date) return
    if (entriesEmpty) setAdding(1)
    setParams((p) => { const n = new URLSearchParams(p); n.delete('ekle'); return n }, { replace: true })
  }, [params, loadedDate, date, entriesEmpty, setParams])

  const trend = useMemo(() => computeTrend(wQ.data ?? []), [wQ.data])
  const ana = trendAt(trend, date)
  const measure = useMemo(() => measuredExpenditure(intakeQ.data ?? [], trend, date), [intakeQ.data, trend, date])

  // "Bu günün kaydı eksik": işaretli gün ölçülen harcamaya girmez.
  async function toggleIncomplete(on: boolean) {
    const { error } = on
      ? await supabase.from('day_flags').upsert({ date, incomplete: true }, { onConflict: 'user_id,date' })
      : await supabase.from('day_flags').delete().eq('date', date)
    if (error) return setError('İşaret kaydedilemedi: ' + error.message)
    setError('')
    qc.invalidateQueries({ queryKey: INTAKE_KEY })
  }

  async function remove(en: MealEntry) {
    if (!confirm(`"${en.name}" silinsin mi?`)) return
    const { error } = await supabase.from('meal_entries').delete().eq('id', en.id)
    if (error) return setError('Silinemedi: ' + error.message)
    afterWrite()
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
    afterWrite()
  }

  // Öğünün kalemlerini şablon olarak kaydeder (tek RPC = tek transaction); aynı adlı şablonun kalemleri değiştirilir.
  async function saveTemplate(name: string, rows: MealEntry[]): Promise<boolean> {
    const items = rows.map((r) => ({
      food_id: r.food_id, name: r.name, amount: r.amount, unit_label: r.unit_label,
      grams: r.grams, kcal: r.kcal, protein: r.protein, carb: r.carb, fat: r.fat, fiber: r.fiber, approx: r.approx,
    }))
    const { error } = await supabase.rpc('save_meal_template', { p_name: name, p_items: items })
    if (error) { setError('Şablon kaydedilemedi: ' + error.message); return false }
    setError('')
    qc.invalidateQueries({ queryKey: TEMPLATES_KEY })
    return true
  }

  const dataError = loadError || wQ.error?.message || intakeQ.error?.message || ''
  const ready = loadedDate === date && !loadError
  const profileReady = !profileQ.isPending && !wQ.isPending && !intakeQ.isPending
  const shown = ready ? entries : [] // eski günün toplamları gösterilmesin
  const t = targetsFor(profile, ana, measure, date)
  const fiber = fiberTotals(shown)
  const fiberT = fiberTarget(t.kcal)
  // Diyet molası: yalnızca bugün için öneri/bitirme; hedef hesabı seçili güne göre (targetsFor).
  const today = todayStr()
  const breakUntil = profile?.break_until ?? null
  const onBreak = breakUntil != null && breakUntil >= today
  const mode = ana != null ? weeklyRateFromGoal(ana, profile?.goal_kg ?? null, profile?.pace_pct ?? null).mode : null
  const suggest = date === today && !onBreak && breakSuggestion(mode, trend, breakUntil, today) && (localStorage.getItem(BREAK_HIDE_KEY) ?? '') < today
  const [, bumpHide] = useState(0)
  async function setBreak(until: string) {
    const { error } = await supabase.from('profiles').upsert({ break_until: until, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) return setError('Mola kaydedilemedi: ' + error.message)
    setError('')
    qc.invalidateQueries({ queryKey: PROFILE_KEY })
  }
  const kcal = sum(shown, 'kcal')
  const protein = sum(shown, 'protein')
  const approxKcal = shown.filter((e) => e.approx).reduce((s, e) => s + e.kcal, 0)

  // Öğünler: kaydı olan numaralar (+ açık olan yeni numara).
  const nums = [...new Set([...entries.map((e) => e.meal), ...(adding != null ? [adding] : [])])].sort((a, b) => a - b)
  const addingNew = adding != null && !entries.some((e) => e.meal === adding)
  const nextNum = nums.length ? nums[nums.length - 1] + 1 : 1

  // Öğünü basılı tutup sürükleme: kartlar yeni sıraya girer, numaralar (1., 2., 3.…) yerinde kalır.
  const [siralaniyor, setSiralaniyor] = useState(false)
  async function siraDegistir(from: number, to: number) {
    const sira = [...nums]
    sira.splice(to, 0, ...sira.splice(from, 1))
    const yeni = new Map(sira.map((eski, i) => [eski, nums[i]]))
    const onceki = entries
    const sonraki = entries.map((r) => ({ ...r, meal: yeni.get(r.meal) ?? r.meal }))
    reqId.current++ // yoldaki eski yükleme yeni sırayı ezmesin
    setEntries(sonraki)
    setError('')
    setSiralaniyor(true)
    // Tek istek: ya hepsi yazılır ya hiçbiri; iki öğünün kalemleri birbirine karışmaz.
    const { error } = await supabase.from('meal_entries').upsert(sonraki.filter((r, i) => r.meal !== onceki[i].meal), { onConflict: 'id' })
    setSiralaniyor(false)
    if (error) {
      if (dateRef.current === date) { setEntries(onceki); setError('Sıra kaydedilemedi: ' + error.message) }
      return
    }
    afterWrite()
  }
  const siralanir = ready && nums.length > 1 && adding == null && editingId == null && savingMeal == null && !siralaniyor
  const surukle = useOgunSirala(siralanir, `${date}:${nums.join()}`, siraDegistir)

  const eksik = new Set((intakeQ.data ?? []).filter((d) => d.incomplete).map((d) => d.date))
  if (flagQ.data) eksik.add(date)

  const toplam = (
      <section className="card">
        <h2>Kalori</h2>
        {dataError ? (
          <>
            <p className="error">{dataError}</p>
            <button onClick={() => { load(); wQ.refetch(); intakeQ.refetch() }}>Tekrar dene</button>
          </>
        ) : !ready || !profileReady ? (
          <p className="muted">Yükleniyor…</p>
        ) : (
          <>
            <p className="big">
              {k0(kcal)} <small>{t.kcal != null && `/ ${k0(t.kcal)} `}kcal</small>
            </p>
            {t.kcal != null ? (
              <Progress value={kcal} target={t.kcal} label="Kalori" />
            ) : (
              !t.measure.ready && <p className="muted"><small>Keşif dönemi: {t.measure.logged}/{t.measure.needLogged} gün · {t.measure.weighIns}/{t.measure.needWeighIns} tartı</small></p>
            )}
            {t.kcal != null && kcal > t.kcal && <p style={{ color: 'var(--warn)', margin: 0 }}><small>+{k0(kcal - t.kcal)} kcal fazla</small></p>}
            <div className="olcu-ikili">
              <div className="olcu-satir">
                <span>Protein</span>
                <span><b>{k0(protein)}</b>{t.protein != null && ` / ${k0(t.protein)}`} g</span>
                <Progress thin kind="floor" value={protein} target={t.protein} label="Protein" />
              </div>
              <div className="olcu-satir">
                <span>Lif</span>
                <span><b>{k0(fiber.total)}</b> / {fiberT} g</span>
                <Progress thin kind="floor" value={fiber.total} target={fiberT} label="Lif" />
              </div>
            </div>
            <p className="muted"><small>
              Karbonhidrat {fmt(sum(shown, 'carb'), 0)} g · Yağ {fmt(sum(shown, 'fat'), 0)} g
              {approxKcal > 0 && ` · ~${k0(approxKcal)} kcal yaklaşık değerlerden`}
              {fiber.unknown > 0 && ` · ${fiber.unknown} kalemin lif bilgisi yok`}
            </small></p>
            <p className="aciklama">Lif hedefi: her 1000 kcal için 14 g (IOM 2005); kalori hedefi yoksa 25 g (EFSA 2010).</p>
            <label className="radio">
              <input type="checkbox" checked={flagQ.data === true} disabled={flagQ.isPending} onChange={(e) => toggleIncomplete(e.target.checked)} />
              <span>Bu günün kaydı eksik<small className="alt">ölçülen harcamaya katılmaz</small></span>
            </label>
          </>
        )}
      </section>
  )
  const ogunler = (
    <>
      {ready && nums.map((n) => {
        const rows = entries.filter((e) => e.meal === n)
        const yRows = yesterday.filter((r) => r.meal === n)
        return (
          <section className={siralanir ? 'card siralanir' : 'card'} key={n} data-ogun={n} onPointerDown={surukle}>
            <div className="meal-head" title={siralanir ? 'Sırasını değiştirmek için basılı tutup sürükle' : undefined}>
              <h2>{mealLabel(n)}</h2>
              <span className="deger">{k0(sum(rows, 'kcal'))} <small className="muted">kcal{genis && rows.length > 0 && ` · ${k0(sum(rows, 'protein'))} g protein`}</small></span>
            </div>
            {savingMeal === n && rows.length > 0 && (
              <TemplateNameForm
                initial={mealLabel(n)}
                existing={templatesQ.data ?? NO_TEMPLATES}
                onSave={async (name) => { if (await saveTemplate(name, rows)) setSavingMeal(null) }}
                onCancel={() => setSavingMeal(null)}
              />
            )}
            <ul className="list">
              {rows.map((en) => (
                <li key={en.id}>
                  {editingId === en.id ? (
                    <EntryEdit entry={en} onDone={(changed) => { setEditingId(null); if (changed) afterWrite() }} />
                  ) : (
                    <>
                      <button className="linkrow" aria-label={`${en.name} düzenle`} onClick={() => setEditingId(en.id)}>
                        <span>
                          {en.name}
                          <small className="alt">{entryDetail(en)}</small>
                        </span>
                        <span className="muted">{en.approx && '~'}{k0(en.kcal)}</span>
                      </button>
                      <button className="small danger" onClick={() => remove(en)} aria-label={`${en.name} sil`} title="Sil"><Ikon ad="sil" boy={18} /></button>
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
                templates={templatesQ.data ?? NO_TEMPLATES}
                onAdded={() => { setAdding(null); afterWrite() }}
                onClose={() => setAdding(null)}
                onFoodSaved={(f) => {
                  // Liste varsa sıralı ekle ya da düzenlenmişse yerine koy (ad, tr); her durumda sunucudan yenile.
                  qc.setQueryData<Food[]>(FOODS_KEY, (prev) => (prev ? [...prev.filter((x) => x.id !== f.id), f].sort((a, b) => a.name.localeCompare(b.name, 'tr')) : prev))
                  qc.invalidateQueries({ queryKey: FOODS_KEY })
                }}
              />
            ) : (
              <div className="alt-eylem">
                <button className="linkbtn" onClick={() => setAdding(n)}>+ Ekle</button>
                {rows.length > 0 && <button className="linkbtn soluk" onClick={() => setSavingMeal(savingMeal === n ? null : n)}>Şablon olarak kaydet</button>}
              </div>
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
    </>
  )
  const su = profileReady && <WaterCard date={date} kg={ana ?? wQ.data?.[wQ.data.length - 1]?.kg ?? null} heightCm={profile?.height_cm ?? null} sex={profile?.sex ?? null} />
  const mola = (
    <>
      {profileReady && onBreak && (
        <p className="muted">
          Diyet molası: {parseDate(breakUntil!).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })} dahil koruma kalorisi{' '}
          <button className="small" onClick={() => setBreak(addDays(today, -1))}>Bitir</button>
        </p>
      )}
      {profileReady && suggest && (
        <section className="card">
          <p>8 haftadır düzenli kilo veriyorsun. İstersen 2 hafta koruma kalorisine geçebilirsin; aralıklı verme, sürekli açığa göre daha iyi sonuç verdi (MATADOR, Byrne 2018).</p>
          <div className="row2">
            <button onClick={() => setBreak(addDays(today, BREAK_DAYS - 1))}>2 hafta mola ver</button>
            <button onClick={() => { localStorage.setItem(BREAK_HIDE_KEY, addDays(today, 14)); bumpHide((n) => n + 1) }}>Şimdi değil</button>
          </div>
        </section>
      )}
    </>
  )
  const besinler = <Link to="/yemek/besinler" className="card nasil-link"><span>Besinlerim<small className="muted">kendi eklediğin besinler ve porsiyonlar</small></span><Ikon ad="ileri" boy={18} /></Link>

  return (
    <div className="genis">
      <DateBar />
      {error && <p className="error">{error}</p>}
      {foodsError && <p className="error">{foodsError}</p>}
      {genis ? (
        // bugün ne kadar kaldı | hangi öğünden geldi | haftanın geneli
        <div className="sutunlar yemek-izgara">
          <div>{toplam}{su}</div>
          <div>{ogunler}</div>
          <div>
            {mola}
            <YediGunYemek secili={{ kcal, protein, fiber: fiber.total }} eksik={eksik} proteinT={t.protein} fiberT={fiberT} />
            {besinler}
          </div>
        </div>
      ) : (
        <div className="duzen">
          <div>{toplam}{ogunler}</div>
          <div>{su}{mola}{besinler}</div>
        </div>
      )}
    </div>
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
    let patch: Record<string, number | null>
    if (manual) {
      const pv = parseNum(p) ?? 0
      if (v == null || !(v >= 0 && v <= 9999)) return setError('Kalori 0 ile 9999 arasında olmalı.')
      if (!(pv >= 0 && pv <= 999)) return setError('Protein 0 ile 999 arasında olmalı.')
      patch = { kcal: v, protein: pv }
    } else {
      if (v == null || !(v > 0 && v <= 100000)) return setError('Geçerli bir miktar gir.')
      const f = v / entry.amount!
      const r = (n: number) => Math.round(n * f * 10) / 10
      patch = { amount: v, grams: r(entry.grams ?? 0), kcal: r(entry.kcal), protein: r(entry.protein), carb: r(entry.carb), fat: r(entry.fat), fiber: entry.fiber == null ? null : r(entry.fiber) }
      if (patch.grams! > 99999 || patch.kcal! > 99999) return setError('Miktar çok büyük.')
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
        <label>{manual ? 'Kalori (kcal)' : `Miktar (${unitName(entry.unit_label)})`}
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
