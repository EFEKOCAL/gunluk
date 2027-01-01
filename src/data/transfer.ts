// Misafir verisini (localStorage) giriş yapılmış hesaba aktarır. Çağrıldığında misafir modu kapalı olmalıdır
// (supabase.from gerçek veritabanına gider).
import { supabase } from '../supabase'
import { clearLocalData, readLocal } from './local'
import { fetchAllPages } from '../lib/fetchAll'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>

export type TransferResult = { inserted: number; skipped: number; error: string }

const BATCH = 200
const strip = (r: Row, ...extra: string[]): Row => {
  const o = { ...r }
  for (const k of ['id', 'user_id', ...extra]) delete o[k]
  return o
}

// Hesapta şemadaki tekil anahtarla (tarih ya da ad) kayıt zaten varsa yerel kayıt atlanır; hesabınki ezilmez.
export async function transferGuestData(): Promise<TransferResult> {
  let inserted = 0
  let skipped = 0
  // Geri alınabilecek (tekil anahtarı olmayan) tablolarda eklenen id'ler: hata olursa silinir, yerel veri de zaten korunur.
  const created: { table: string; ids: string[] }[] = []

  async function insertRows(table: string, rows: Row[], track = false) {
    for (let i = 0; i < rows.length; i += BATCH) {
      const part = rows.slice(i, i + BATCH)
      const { error } = await supabase.from(table).insert(part)
      if (error) throw new Error(`${table}: ${error.message}`)
      inserted += part.length
      if (track) created.push({ table, ids: part.map((r) => r.id) })
    }
  }

  async function existing(table: string, cols: string): Promise<Row[]> {
    const r = await fetchAllPages<Row>(() => supabase.from(table).select(cols).order('id', { ascending: true }))
    if (r.error) throw new Error(`${table}: ${r.error.message}`)
    return r.data
  }

  // Tarih (ya da user_id) anahtarlı tablolar: hesapta olmayanlar eklenir.
  async function byDate(table: string, mapRow: (r: Row) => Row = (r) => strip(r)) {
    const local = readLocal(table)
    if (!local.length) return
    const r = await fetchAllPages<Row>(() => supabase.from(table).select('date').order('date', { ascending: true }))
    if (r.error) throw new Error(`${table}: ${r.error.message}`)
    const have = new Set(r.data.map((x) => String(x.date)))
    const fresh = local.filter((x) => !have.has(String(x.date)))
    skipped += local.length - fresh.length
    await insertRows(table, fresh.map(mapRow))
  }

  // Başka bir sütunla (course_key gibi) tekil tablolar: hesapta olmayanlar eklenir.
  async function byKey(table: string, key: string) {
    const local = readLocal(table)
    if (!local.length) return
    const r = await fetchAllPages<Row>(() => supabase.from(table).select(key).order(key, { ascending: true }))
    if (r.error) throw new Error(`${table}: ${r.error.message}`)
    const have = new Set(r.data.map((x) => String(x[key])))
    const fresh = local.filter((x) => !have.has(String(x[key])))
    skipped += local.length - fresh.length
    await insertRows(table, fresh.map((x) => strip(x)))
  }

  try {
    // profiles: hesapta profil varsa hesabınki kalır
    const prof = readLocal('profiles')[0]
    if (prof) {
      const { data, error } = await supabase.from('profiles').select('height_cm').maybeSingle()
      if (error) throw new Error('profiles: ' + error.message)
      if (data) skipped++
      else await insertRows('profiles', [strip(prof)])
    }

    await byDate('weights')
    await byDate('measurements')
    await byDate('day_flags')
    await byDate('sleep_logs')
    await byDate('day_checkins') // yerelde satır yoksa hesaba istek atılmaz
    await byKey('course_plans', 'course_key')

    // foods: hesapta aynı adlı (büyük/küçük harf fark etmez) kendi besini varsa atlanır; referanslar onun id'sine bağlanır.
    const idMap = new Map<string, string>()
    const localFoods = readLocal('foods')
    if (localFoods.length) {
      const have = new Map<string, string>()
      for (const f of await existing('foods', 'id,name,user_id')) if (f.user_id) have.set(String(f.name).toLowerCase(), f.id)
      const fresh: Row[] = []
      for (const f of localFoods) {
        const mine = have.get(String(f.name).toLowerCase())
        if (mine) { idMap.set(f.id, mine); skipped++ }
        else {
          const id = crypto.randomUUID()
          idMap.set(f.id, id)
          fresh.push({ ...strip(f), id })
        }
      }
      await insertRows('foods', fresh)
    }
    const food = (id: string | null) => (id ? idMap.get(id) ?? id : null) // hazır listedeki besinlerin id'si aynen kalır

    await insertRows('meal_entries', readLocal('meal_entries').map((e) => ({ ...strip(e), id: crypto.randomUUID(), food_id: food(e.food_id) })), true)

    // meal_templates: aynı adlı şablon varsa şablon ve kalemleri atlanır
    const localTpls = readLocal('meal_templates')
    if (localTpls.length) {
      const have = new Set((await existing('meal_templates', 'id,name')).map((t) => String(t.name).toLowerCase()))
      const items = readLocal('meal_template_items')
      const freshTpls: Row[] = []
      const freshItems: Row[] = []
      for (const t of localTpls) {
        const mine = items.filter((i) => i.template_id === t.id)
        if (have.has(String(t.name).toLowerCase())) { skipped += 1 + mine.length; continue }
        const id = crypto.randomUUID()
        freshTpls.push({ ...strip(t), id })
        for (const i of mine) freshItems.push({ ...strip(i), id: crypto.randomUUID(), template_id: id, food_id: food(i.food_id) })
      }
      await insertRows('meal_templates', freshTpls, true)
      await insertRows('meal_template_items', freshItems)
    }

    // books (+ reading_logs, book_notes): tekil anahtarı yok, hepsi eklenir; book_id yeniden eşlenir
    const bookMap = new Map<string, string>()
    const books = readLocal('books').map((b) => {
      const id = crypto.randomUUID()
      bookMap.set(b.id, id)
      return { ...strip(b), id }
    })
    await insertRows('books', books, true)
    const remap = (r: Row) => ({ ...strip(r), id: crypto.randomUUID(), book_id: bookMap.get(r.book_id) })
    await insertRows('reading_logs', readLocal('reading_logs').filter((r) => bookMap.has(r.book_id)).map(remap))
    await insertRows('book_notes', readLocal('book_notes').filter((r) => bookMap.has(r.book_id)).map(remap))

    // reminders: doğrudan eklenir, id yenilenir
    await insertRows('reminders', readLocal('reminders').map((r) => ({ ...strip(r), id: crypto.randomUUID() })), true)

    await insertRows('gym_workouts', readLocal('gym_workouts').map((r) => ({ ...strip(r), id: crypto.randomUUID() })))
    await insertRows('calendar_events', readLocal('calendar_events').map((r) => ({ ...strip(r), id: crypto.randomUUID() })), true)
    // water_logs: doğrudan eklenir, id yenilenir
    await insertRows('water_logs', readLocal('water_logs').map((r) => ({ ...strip(r), id: crypto.randomUUID() })), true)

    // habits (+ habit_logs): hepsi eklenir; habit_id yeniden eşlenir
    const habitMap = new Map<string, string>()
    const habits = readLocal('habits').map((h) => {
      const id = crypto.randomUUID()
      habitMap.set(h.id, id)
      return { ...strip(h), id }
    })
    await insertRows('habits', habits, true)
    await insertRows(
      'habit_logs',
      readLocal('habit_logs').filter((l) => habitMap.has(l.habit_id)).map((l) => ({ ...strip(l), id: crypto.randomUUID(), habit_id: habitMap.get(l.habit_id) })),
    )

    clearLocalData()
    return { inserted, skipped, error: '' }
  } catch (e) {
    // Yarım kalan aktarım tekrar denenince çift kayıt oluşmasın: eklenen id'li kayıtları geri al (en iyi çaba).
    for (const c of created.reverse()) {
      for (let i = 0; i < c.ids.length; i += 100) await supabase.from(c.table).delete().in('id', c.ids.slice(i, i + 100))
    }
    return { inserted: 0, skipped: 0, error: e instanceof Error ? e.message : String(e) }
  }
}
