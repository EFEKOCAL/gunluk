// Misafir modu: supabase.from / supabase.rpc çağrılarını cihazdaki localStorage'da karşılayan küçük taklit katman.
// Yalnızca uygulamanın gerçekten kullandığı sorgu yöntemlerini destekler (aşağıdaki Query sınıfı).
// auth ve functions gerçek istemcide kalır (functions misafirde hata döner). Şemadaki CHECK kısıtları taklit edilmez.
import { useSyncExternalStore } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { queryClient } from './client'
import { addDays, todayStr } from '../date'
import { fetchAllPages } from '../lib/fetchAll'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>
type Err = { message: string; code?: string; details: string; hint: string }
type Result = { data: any; error: Err | null; count: null; status: number; statusText: string }

const PREFIX = 'gunluk-misafir:'
const GUEST_USER = 'misafir'

// ---------------------------------------------------------------------------
// Mod: oturum yoksa misafir. App, auth olaylarına göre ayarlar.
// ---------------------------------------------------------------------------

let guest = false
let ornek = false // misafir örnek verilerle mi geziyor (ornek.ts)
const listeners = new Set<() => void>()

export const isGuest = () => guest

// Mod değişince önbellekteki veriler (öteki moda ait) atılır.
export function setGuest(v: boolean, o = false) {
  if (guest === v && ornek === (v && o)) return
  guest = v
  ornek = v && o
  queryClient.clear()
  listeners.forEach((l) => l())
}

const abone = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

export function useGuest(): boolean {
  return useSyncExternalStore(abone, isGuest)
}
export const useOrnek = () => useSyncExternalStore(abone, () => ornek)

// ---------------------------------------------------------------------------
// Depolama
// ---------------------------------------------------------------------------

// Aktarılan / silinen veri tabloları (activities misafirde yazılmaz; study_sessions Odak'ın cihazdaki kaydından okunur).
export const LOCAL_TABLES = [
  'profiles', 'weights', 'measurements', 'day_flags', 'foods', 'meal_entries',
  'meal_templates', 'meal_template_items', 'books', 'reading_logs', 'book_notes',
  'reminders', 'habits', 'habit_logs', 'water_logs', 'sleep_logs', 'course_plans', 'day_checkins', 'gym_workouts', 'calendar_events',
] as const

// Depo: misafir verisi ya da giriş yapmış kullanıcının çevrimdışı aynası (offline.ts). user = yeni satırların user_id'si.
export type Store = { prefix: string; user: string }
export const GUEST_STORE: Store = { prefix: PREFIX, user: GUEST_USER }
// Örnek veriler ayrı depoda durur: hasLocalData, yedek ve hesaba aktarma yalnızca GUEST_STORE'a baktığı için bunları hiç görmez.
export const ORNEK_STORE: Store = { prefix: 'gunluk-ornek:', user: 'ornek' }
const misafirDeposu = () => (ornek ? ORNEK_STORE : GUEST_STORE)

// Misafirin çalışma oturumları: Odak'ın (public/kendine-gel) bu cihazdaki bitmiş blokları, study_sessions satırı olarak (odak-db.js deriveBlocks ile aynı).
function odakBloklari(): Row[] {
  try {
    const list = JSON.parse(localStorage.getItem('kendinegel.v1') ?? 'null')?.entries
    return (Array.isArray(list) ? list : []).filter((e: any) => e?.id && Number.isFinite(e.ts) && Number.isFinite(e.endTs) && e.endTs > 0).map((e: any) => {
      const pay = typeof e.focusShare === 'number' ? e.focusShare : null
      const ders = e.course === 'diger' ? `Diğer${e.courseOther ? `: ${e.courseOther}` : ''}` : e.course
      return {
        id: e.id, source: 'kendine_gel', course_id: e.course || null, course_title: ders || e.task || null, map: null,
        started_at: new Date(e.ts).toISOString(), ended_at: new Date(e.endTs).toISOString(),
        minutes: Math.round(e.actualMin || 0), net_minutes: pay == null ? null : Math.round((e.actualMin || 0) * pay), focus_share: pay,
        distractions: (e.distr || []).length, task: e.task || null, answers: 0, correct: 0,
      }
    })
  } catch {
    return []
  }
}

export function readLocal(table: string, store: Store = GUEST_STORE): Row[] {
  try {
    const v = JSON.parse(localStorage.getItem(store.prefix + table) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}
export const writeLocal = (table: string, rows: Row[], store: Store = GUEST_STORE) =>
  localStorage.setItem(store.prefix + table, JSON.stringify(rows))

export const hasLocalData = () => LOCAL_TABLES.some((t) => readLocal(t).length > 0)
export const clearLocalData = () => LOCAL_TABLES.forEach((t) => localStorage.removeItem(PREFIX + t))

// Yedek dosyası: { app, version, exported_at, tables: { tablo: [satırlar] } }
const BACKUP_VERSION = 1
export function exportLocal(): string {
  const tables: Record<string, Row[]> = {}
  for (const t of LOCAL_TABLES) tables[t] = readLocal(t)
  return JSON.stringify({ app: 'gunluk', version: BACKUP_VERSION, exported_at: new Date().toISOString(), tables }, null, 2)
}

// Biçimi doğrular ve yerel veriyi yedekle değiştirir. Geçersizse anlaşılır bir Error fırlatır, hiçbir şey yazmaz.
export function importLocal(text: string) {
  let j: any
  try { j = JSON.parse(text) } catch { throw new Error('Dosya okunamadı: geçerli bir JSON dosyası değil.') }
  if (!j || j.app !== 'gunluk' || !j.tables || typeof j.tables !== 'object') throw new Error('Bu dosya bir Günlük yedeği değil.')
  if (j.version !== BACKUP_VERSION) throw new Error('Yedeğin sürümü desteklenmiyor.')
  const known = new Set<string>(LOCAL_TABLES)
  for (const [name, rows] of Object.entries<any>(j.tables)) {
    if (!known.has(name)) throw new Error(`Yedekte bilinmeyen tablo var: ${name}`)
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) throw new Error(`Yedekteki "${name}" tablosu geçersiz.`)
  }
  for (const t of LOCAL_TABLES) writeLocal(t, j.tables[t] ?? [])
}

// ---------------------------------------------------------------------------
// Tablo tanımları: varsayılanlar, tekil kısıtlar, birincil anahtar (schema.sql ile aynı)
// ---------------------------------------------------------------------------

type Spec = { def: (user: string) => Row; pk: string[]; unique?: string[][]; ci?: string[] }
const uid = () => crypto.randomUUID()
const own = (user: string): Row => ({ id: uid(), user_id: user, created_at: new Date().toISOString() })

export const SPEC: Record<string, Spec> = {
  weights: { def: own, pk: ['id'], unique: [['user_id', 'date']] },
  profiles: { def: (u) => ({ user_id: u, measure_weekday: 1, updated_at: new Date().toISOString() }), pk: ['user_id'] },
  measurements: { def: own, pk: ['id'], unique: [['user_id', 'date']] },
  day_flags: { def: (u) => ({ user_id: u, incomplete: false }), pk: ['user_id', 'date'] },
  foods: {
    def: (u) => ({ ...own(u), unit: 'g', protein: 0, carb: 0, fat: 0, portions: [], approx: false, source: null }),
    pk: ['id'], unique: [['user_id', 'name']], ci: ['name'],
  },
  meal_entries: { def: (u) => ({ ...own(u), protein: 0, carb: 0, fat: 0, approx: false }), pk: ['id'] },
  meal_templates: { def: own, pk: ['id'], unique: [['user_id', 'name']], ci: ['name'] },
  meal_template_items: { def: () => ({ id: uid(), position: 0, protein: 0, carb: 0, fat: 0, approx: false }), pk: ['id'] },
  books: { def: (u) => ({ ...own(u), start_page: 0, status: 'okunuyor', liked: false }), pk: ['id'] },
  reading_logs: { def: own, pk: ['id'], unique: [['book_id', 'date']] },
  book_notes: { def: (u) => ({ ...own(u), kind: 'not' }), pk: ['id'] },
  reminders: { def: own, pk: ['id'] },
  habits: { def: (u) => ({ ...own(u), kind: 'amount', source: 'manual', weekdays: [1, 2, 3, 4, 5, 6, 7], levels: [], position: 0 }), pk: ['id'] },
  habit_logs: { def: own, pk: ['id'], unique: [['habit_id', 'date']] },
  water_logs: { def: own, pk: ['id'] },
  sleep_logs: { def: own, pk: ['id'], unique: [['user_id', 'date']] },
  course_plans: { def: own, pk: ['id'], unique: [['user_id', 'course_key']] },
  day_checkins: { def: (u) => ({ ...own(u), soreness: null, sharp: false, sleep_quality: null, energy: null, stress: null, mood: null }), pk: ['id'], unique: [['user_id', 'date']] },
  calendar_events: { def: (u) => ({ ...own(u), start_time: null, end_time: null, kind: 'kisisel', place: null, note: null, off: false }), pk: ['id'] },
  gym_workouts: { def: (u) => ({ ...own(u), started_at: new Date().toISOString(), exercises: [] }), pk: ['id'] },
}

// Silme sırasında ON DELETE CASCADE / SET NULL karşılığı.
const CASCADE: Record<string, { table: string; col: string; nullify?: boolean }[]> = {
  books: [{ table: 'reading_logs', col: 'book_id' }, { table: 'book_notes', col: 'book_id' }],
  habits: [{ table: 'habit_logs', col: 'habit_id' }],
  meal_templates: [{ table: 'meal_template_items', col: 'template_id' }],
  foods: [{ table: 'meal_entries', col: 'food_id', nullify: true }, { table: 'meal_template_items', col: 'food_id', nullify: true }],
}

// Gömülü ilişkiler: select('…, books(title)') ve select('…, meal_template_items(…)').
const EMBED: Record<string, Record<string, { table: string; col: string; many: boolean }>> = {
  reading_logs: { books: { table: 'books', col: 'book_id', many: false } },
  meal_templates: { meal_template_items: { table: 'meal_template_items', col: 'template_id', many: true } },
}

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------

class Fail extends Error {
  constructor(message: string, public code?: string) { super(message) }
}
const dupFail = () => new Fail('duplicate key value violates unique constraint', '23505')

const list = (v: any): Row[] => (Array.isArray(v) ? v : [v])

// Aynı değer mi (SQL'de null hiçbir şeye eşit değildir).
function same(a: any, b: any, ci?: boolean): boolean {
  if (a == null || b == null) return false
  return ci ? String(a).toLowerCase() === String(b).toLowerCase() : String(a) === String(b)
}
const dupIn = (spec: Spec, row: Row, others: Row[]) =>
  others.some((o) => spec.unique?.some((cols) => cols.every((c) => same(row[c], o[c], spec.ci?.includes(c)))))

// Karşılaştırma (süzgeç için): sayılar sayısal, geri kalan metin (ISO tarih/saat metni sıralı karşılaşır).
function cmpv(a: any, b: any): number | null {
  if (a == null || b == null) return null
  if (typeof a === 'number' || typeof b === 'number') return Number(a) - Number(b)
  const x = String(a), y = String(b)
  // Zaman damgaları farklı biçimde gelebilir ("+00:00" / ".000Z"): zaman olarak karşılaştır.
  if (TS.test(x) && TS.test(y)) return Date.parse(x) - Date.parse(y)
  return x < y ? -1 : x > y ? 1 : 0
}
const TS = /^\d{4}-\d\d-\d\dT\d\d:\d\d/

// Sıralama: artan düzende null en sonda, azalanda en başta (Postgres varsayılanı).
function sortCmp(a: any, b: any): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' || typeof b === 'number' || typeof a === 'boolean') return Number(a) - Number(b)
  return String(a).localeCompare(String(b), 'tr')
}

// "a,b,books(x,y)" → ["a","b","books(x,y)"] (parantez içindeki virgüller bölmez)
function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

function project(table: string, rows: Row[], cols: string, store: Store): Row[] {
  const items = splitTop(cols)
  const embeds = items.map((it) => {
    const m = it.match(/^(\w+)\((.*)\)$/)
    if (!m) return null
    const rel = EMBED[table]?.[m[1]]
    if (!rel) throw new Fail(`Misafir modunda desteklenmeyen ilişki: ${table}.${m[1]}`)
    return { name: m[1], rel, cols: m[2], pool: readLocal(rel.table, store) }
  })
  return rows.map((r) => {
    const o: Row = {}
    items.forEach((it, i) => {
      const e = embeds[i]
      if (it === '*') Object.assign(o, r)
      else if (e) {
        if (e.rel.many) o[e.name] = project(e.rel.table, e.pool.filter((c) => c[e.rel.col] === r.id), e.cols, store)
        else {
          const p = e.pool.find((x) => x.id === r[e.rel.col])
          o[e.name] = p ? project(e.rel.table, [p], e.cols, store)[0] : null
        }
      } else o[it] = r[it] ?? null
    })
    return o
  })
}

const done = (data: any): Result => ({ data, error: null, count: null, status: 200, statusText: 'OK' })
const fail = (e: unknown): Result => {
  const f = e instanceof Fail ? e : null
  const message = f ? f.message : e instanceof Error ? e.message : String(e)
  return { data: null, error: { message, code: f?.code, details: '', hint: '' }, count: null, status: 400, statusText: 'Bad Request' }
}

// ---------------------------------------------------------------------------
// Sorgu oluşturucu (supabase-js'in thenable'ına benzer)
// ---------------------------------------------------------------------------

type Op = 'select' | 'insert' | 'update' | 'delete' | 'upsert'

class Query implements PromiseLike<Result> {
  private op: Op | null = null
  private cols = '*'
  private returning = false
  private body: any = null
  private conflict: string[] | null = null
  private ignoreDup = false
  private tests: ((r: Row) => boolean)[] = []
  private sorts: { col: string; asc: boolean }[] = []
  private skip = 0
  private max: number | null = null
  private mode: 'many' | 'single' | 'maybe' = 'many'

  constructor(private table: string, private globalFoods: () => Promise<Row[]>, private store: Store) {}

  select(cols = '*') {
    if (this.op === null) this.op = 'select'
    else this.returning = true
    this.cols = cols
    return this
  }
  insert(v: any) { this.op = 'insert'; this.body = v; return this }
  update(v: any) { this.op = 'update'; this.body = v; return this }
  delete() { this.op = 'delete'; return this }
  upsert(v: any, o?: { onConflict?: string; ignoreDuplicates?: boolean }) {
    this.op = 'upsert'
    this.body = v
    this.conflict = o?.onConflict ? o.onConflict.split(',').map((s) => s.trim()) : null
    this.ignoreDup = Boolean(o?.ignoreDuplicates)
    return this
  }

  eq(c: string, v: any) { this.tests.push((r) => same(r[c], v)); return this }
  in(c: string, vs: any[]) { this.tests.push((r) => vs.some((v) => same(r[c], v))); return this }
  gte(c: string, v: any) { return this.rel(c, v, (x) => x >= 0) }
  lte(c: string, v: any) { return this.rel(c, v, (x) => x <= 0) }
  lt(c: string, v: any) { return this.rel(c, v, (x) => x < 0) }
  private rel(c: string, v: any, f: (x: number) => boolean) {
    this.tests.push((r) => { const x = cmpv(r[c], v); return x !== null && f(x) })
    return this
  }

  order(col: string, o?: { ascending?: boolean }) { this.sorts.push({ col, asc: o?.ascending !== false }); return this }
  limit(n: number) { this.max = n; return this }
  range(a: number, b: number) { this.skip = a; this.max = b - a + 1; return this }
  single() { this.mode = 'single'; return this }
  maybeSingle() { this.mode = 'maybe'; return this }

  then<A = Result, B = never>(
    onfulfilled?: ((v: Result) => A | PromiseLike<A>) | null,
    onrejected?: ((r: any) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.run().then(onfulfilled, onrejected)
  }

  private async run(): Promise<Result> {
    try {
      const rows = this.op === 'select' ? await this.read() : this.write()
      if (this.op !== 'select' && !this.returning) return done(null)
      const out = project(this.table, rows, this.cols, this.store)
      if (this.mode === 'many') return done(out)
      if (out.length === 1) return done(out[0])
      if (this.mode === 'maybe' && out.length === 0) return done(null)
      throw new Fail('JSON object requested, multiple (or no) rows returned', 'PGRST116')
    } catch (e) {
      return fail(e)
    }
  }

  private async read(): Promise<Row[]> {
    // Hazır besin listesi gerçek veritabanından (anon), kendi besinleri yerelden.
    const misafir = this.store === GUEST_STORE || this.store === ORNEK_STORE
    let rows = misafir && this.table === 'study_sessions' ? odakBloklari() : this.table === 'foods' ? [...(await this.globalFoods()), ...readLocal('foods', this.store)] : readLocal(this.table, this.store)
    rows = rows.filter((r) => this.tests.every((f) => f(r)))
    const sorts = this.sorts
    if (sorts.length) {
      rows = rows
        .map((r, i) => ({ r, i }))
        .sort((x, y) => {
          for (const s of sorts) {
            const a = x.r[s.col], b = y.r[s.col]
            const c = sortCmp(a, b)
            if (c !== 0) return s.asc ? c : -c
          }
          return x.i - y.i
        })
        .map((x) => x.r)
    }
    return this.max == null ? rows.slice(this.skip) : rows.slice(this.skip, this.skip + this.max)
  }

  private write(): Row[] {
    const t = this.table
    const spec = SPEC[t]
    if (!spec) throw new Fail(`"${t}" tablosu bu modda yazılamaz`)
    const st = this.store
    const def = () => spec.def(st.user)
    const save = (table: string, rows: Row[]) => writeLocal(table, rows, st)
    const cur = readLocal(t, st)

    if (this.op === 'insert') {
      const add: Row[] = []
      for (const raw of list(this.body)) {
        const row = { ...def(), ...raw }
        if (dupIn(spec, row, [...cur, ...add])) throw dupFail()
        add.push(row)
      }
      save(t, [...cur, ...add])
      return add
    }

    if (this.op === 'upsert') {
      const cols = this.conflict ?? spec.pk
      const next = [...cur]
      const out: Row[] = []
      for (const raw of list(this.body)) {
        const full = { ...def(), ...raw }
        const idx = next.findIndex((r) => cols.every((c) => same(r[c], full[c], spec.ci?.includes(c))))
        if (idx >= 0) {
          if (this.ignoreDup) continue
          const merged = { ...next[idx], ...raw }
          if (dupIn(spec, merged, next.filter((_, i) => i !== idx))) throw dupFail()
          next[idx] = merged
          out.push(merged)
        } else {
          if (dupIn(spec, full, next)) throw dupFail()
          next.push(full)
          out.push(full)
        }
      }
      save(t, next)
      return out
    }

    const hit = new Set(cur.filter((r) => this.tests.every((f) => f(r))))
    if (this.op === 'update') {
      const next = cur.map((r) => (hit.has(r) ? { ...r, ...this.body } : r))
      const changed = next.filter((r, i) => hit.has(cur[i]))
      for (const u of changed) if (dupIn(spec, u, next.filter((x) => x !== u))) throw dupFail()
      save(t, next)
      return changed
    }

    // delete
    const gone = cur.filter((r) => hit.has(r))
    save(t, cur.filter((r) => !hit.has(r)))
    const ids = new Set(gone.map((r) => r.id))
    for (const c of CASCADE[t] ?? []) {
      const child = readLocal(c.table, st)
      save(
        c.table,
        c.nullify
          ? child.map((r) => (ids.has(r[c.col]) ? { ...r, [c.col]: null } : r))
          : child.filter((r) => !ids.has(r[c.col])),
      )
    }
    return gone
  }
}

// ---------------------------------------------------------------------------
// RPC karşılıkları (schema.sql'deki fonksiyonların JS karşılığı)
// ---------------------------------------------------------------------------

function rpcLocal(fn: string, args: Row, st: Store): any {
  const put = (t: string, rows: Row[]) => writeLocal(t, rows, st)
  if (fn === 'strava_status') {
    const cached = readLocal('_strava_status', st) // çevrimdışı aynada son bilinen durum
    return cached.length ? cached : [{ connected: false, athlete_id: null, last_sync: null }]
  }

  if (fn === 'daily_intake') {
    const by = new Map<string, { date: string; kcal: number; protein: number; entries: number }>()
    for (const m of readLocal('meal_entries', st)) {
      if (m.date < args.p_from || m.date > args.p_to) continue
      const g = by.get(m.date) ?? { date: m.date, kcal: 0, protein: 0, entries: 0 }
      g.kcal += Number(m.kcal)
      g.protein += Number(m.protein)
      g.entries++
      by.set(m.date, g)
    }
    return [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
  }

  if (fn === 'food_usage') {
    const from = addDays(todayStr(), -Number(args.p_days))
    const rows = readLocal('meal_entries', st)
      .filter((m) => m.food_id && m.date >= from)
      // en yeniden eskiye: gün, oluşturulma, id
      .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : String(b.created_at).localeCompare(String(a.created_at)) || String(b.id).localeCompare(String(a.id))))
    const by = new Map<string, { food_id: string; uses: number; last_amount: any; last_unit_label: any; last_used: string }>()
    for (const m of rows) {
      const g = by.get(m.food_id)
      if (g) g.uses++
      else by.set(m.food_id, { food_id: m.food_id, uses: 1, last_amount: m.amount ?? null, last_unit_label: m.unit_label ?? null, last_used: m.date })
    }
    return [...by.values()]
  }

  if (fn === 'save_meal_template') {
    const name = String(args.p_name ?? '').trim()
    if (name.length < 1 || name.length > 80) throw new Fail('Şablon adı 1 ile 80 karakter arasında olmalı.')
    const items = args.p_items
    if (!Array.isArray(items) || items.length === 0) throw new Fail('Şablonda en az bir kalem olmalı.')
    const tpls = readLocal('meal_templates', st)
    let id: string
    const old = tpls.find((t) => t.name.toLowerCase() === name.toLowerCase())
    if (old) {
      id = old.id
      put('meal_templates', tpls.map((t) => (t === old ? { ...t, name } : t)))
      put('meal_template_items', readLocal('meal_template_items', st).filter((i) => i.template_id !== id))
    } else {
      const row: Row = { ...SPEC.meal_templates.def(st.user), name }
      id = row.id
      put('meal_templates', [...tpls, row])
    }
    const rows = items.map((it: Row, i: number) => ({
      ...SPEC.meal_template_items.def(st.user),
      template_id: id,
      position: i,
      food_id: it.food_id ?? null,
      name: it.name,
      amount: it.amount ?? null,
      unit_label: it.unit_label ?? null,
      grams: it.grams ?? null,
      kcal: it.kcal,
      protein: it.protein ?? 0,
      carb: it.carb ?? 0,
      fat: it.fat ?? 0,
      fiber: it.fiber ?? null,
      approx: it.approx ?? false,
    }))
    put('meal_template_items', [...readLocal('meal_template_items', st), ...rows])
    return id
  }

  throw new Fail(`Misafir modunda desteklenmeyen işlev: ${fn}`)
}

// ---------------------------------------------------------------------------
// İstemci
// ---------------------------------------------------------------------------

export function createLocalClient(real: SupabaseClient) {
  // Herkese açık besin listesi: anon olarak okunur (foods_select politikası anon'a yalnızca user_id null satırları gösterir).
  let globals: Promise<Row[]> | null = null
  const globalFoods = () => {
    if (!globals) {
      globals = fetchAllPages<Row>(() => real.from('foods').select('*').is('user_id', null).order('id', { ascending: true })).then((r) => {
        if (r.error) { globals = null; throw new Fail('Hazır besin listesi yüklenemedi: ' + r.error.message) }
        return r.data
      })
    }
    return globals
  }

  return {
    from: (table: string) => new Query(table, globalFoods, misafirDeposu()),
    rpc: async (fn: string, args: Row = {}): Promise<Result> => {
      try { return done(rpcLocal(fn, args, misafirDeposu())) } catch (e) { return fail(e) }
    },
    functions: {
      invoke: async () => ({ data: null, error: { message: 'Bu özellik yalnızca site sahibinin hesabında kullanılabilir.' } }),
    },
  }
}

// Giriş yapmış kullanıcının çevrimdışı aynası: hazır besinler de aynada olduğundan ayrıca indirilmez.
export function createStoreClient(store: Store) {
  const none = async () => [] as Row[]
  return {
    from: (table: string) => new Query(table, none, store),
    rpc: async (fn: string, args: Row = {}): Promise<Result> => {
      try { return done(rpcLocal(fn, args, store)) } catch (e) { return fail(e) }
    },
  }
}
