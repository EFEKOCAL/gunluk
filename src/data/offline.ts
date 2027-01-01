// Çevrimdışı çalışma (giriş yapmış kullanıcı için).
//
// 1) Ayna: girişte, senkrondan sonra ve çevrimiçi her yazmadan kısa süre sonra son DAYS günün kayıtları ve
//    kalıcı listeler (profil, besinler, alışkanlıklar, kitaplar, şablonlar…) localStorage'a indirilir.
// 2) supabase.from / supabase.rpc çağrıları burada kaydedilir. Çevrimiçiyken gerçek veritabanına gider;
//    ağ yoksa (ya da gönderilmeyi bekleyen kayıt varsa) aynı çağrı aynada (local.ts) çalışır.
// 3) Çevrimdışı yazmalar aynaya işlenir ve "giden kutusu"na sırayla eklenir. Bağlantı gelince sırayla
//    veritabanına gönderilir; gönderilemeyen kayıt silinmez, "gönderilemedi" listesinde kullanıcıya gösterilir.
// 4) "JWT expired" gibi oturum hatalarında oturum yenilenir ve istek bir kez tekrarlanır.
import { useSyncExternalStore } from 'react'
import { isAuthRetryableFetchError, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { queryClient } from './client'
import { SPEC, createStoreClient, writeLocal, type Store } from './local'
import { addDays, parseDate, todayStr } from '../date'
import { fetchAllPages } from '../lib/fetchAll'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>
type Res = { data: any; error: { message: string; code?: string; details?: string; hint?: string } | null; count: any; status: number; statusText: string }
type Call = [string, any[]]
type Target = { kind: 'from'; table: string } | { kind: 'rpc'; fn: string; args: Row }
type Item = { id: string; target: Target; calls: Call[]; at: string }
type FailedItem = Item & { error: string }

export const DAYS = 3 // bugün + önceki 3 gün aynada tutulur
const WRITE_OPS = new Set(['insert', 'update', 'upsert', 'delete'])
const WRITE_RPC = new Set(['save_meal_template']) // sunucuda kimlik üreten işlem: çevrimdışı sıraya alınmaz
// strava.ts'teki ACTIVITY_COLUMNS ile aynı (+ start_date); raw sütunu büyük olduğundan indirilmez.
const ACTIVITY_COLS = 'id,user_id,name,sport_type,start_date,start_date_local,distance_m,moving_time_s,avg_speed,avg_hr,calories,elevation_gain_m,hr_zones'

// Tarihli tablolar yalnızca son DAYS gün; geri kalanı tümüyle.
const DATED: { table: string; col: string; cols?: string; iso?: boolean; order?: string; optional?: boolean }[] = [
  { table: 'weights', col: 'date' },
  { table: 'measurements', col: 'date' },
  { table: 'day_flags', col: 'date', order: 'date' },
  { table: 'meal_entries', col: 'date' },
  { table: 'reading_logs', col: 'date' },
  { table: 'habit_logs', col: 'date' },
  { table: 'water_logs', col: 'date' },
  { table: 'sleep_logs', col: 'date' },
  { table: 'day_checkins', col: 'date', optional: true }, // canlıda henüz olmayabilir
  { table: 'study_sessions', col: 'started_at', iso: true },
  { table: 'activities', col: 'start_date_local', cols: ACTIVITY_COLS },
]
const WHOLE: { table: string; order: string; optional?: boolean }[] = [
  { table: 'profiles', order: 'user_id' },
  { table: 'foods', order: 'id' },
  { table: 'meal_templates', order: 'id' },
  { table: 'meal_template_items', order: 'id' },
  { table: 'books', order: 'id' },
  { table: 'book_notes', order: 'id' },
  { table: 'reminders', order: 'id' },
  { table: 'habits', order: 'id' },
  { table: 'course_plans', order: 'id' },
  { table: 'calendar_events', order: 'id', optional: true },
  { table: 'gym_workouts', order: 'id', optional: true }, // salonda çekmeyebilir: "geçen sefer" için geçmişin tamamı
]

// ---------------------------------------------------------------------------
// Durum
// ---------------------------------------------------------------------------

let real: SupabaseClient
let user: string | null = null
let netDown = false
let syncing = false
let mirrorTimer: ReturnType<typeof setTimeout> | null = null

const k = {
  mirror: (u: string) => `gunluk-ayna:${u}:`,
  outbox: (u: string) => `gunluk-giden:${u}`,
  failed: (u: string) => `gunluk-gonderilemedi:${u}`,
  mirrorAt: (u: string) => `gunluk-ayna-zamani:${u}`,
}
const store = (): Store => ({ prefix: k.mirror(user!), user: user! })

function readJson<T>(key: string, def: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? def } catch { return def }
}
const outbox = (): Item[] => (user ? readJson<Item[]>(k.outbox(user), []) : [])
const failedList = (): FailedItem[] => (user ? readJson<FailedItem[]>(k.failed(user), []) : [])
const saveOutbox = (v: Item[]) => user && localStorage.setItem(k.outbox(user), JSON.stringify(v))
const saveFailed = (v: FailedItem[]) => user && localStorage.setItem(k.failed(user), JSON.stringify(v))

export type OfflineState = { user: string | null; offline: boolean; pending: number; failed: FailedItem[]; syncing: boolean; mirrorAt: string | null }
const listeners = new Set<() => void>()
let snap: OfflineState = { user: null, offline: false, pending: 0, failed: [], syncing: false, mirrorAt: null }
function emit() {
  snap = {
    user,
    offline: netDown || !navigator.onLine,
    pending: outbox().length,
    failed: failedList(),
    syncing,
    mirrorAt: user ? localStorage.getItem(k.mirrorAt(user)) : null,
  }
  listeners.forEach((l) => l())
}
export function useOffline(): OfflineState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => snap)
}

// ---------------------------------------------------------------------------
// Hata türleri
// ---------------------------------------------------------------------------

const NET_RE = /failed to fetch|networkerror|load failed|fetch failed|network request failed/i
const isNet = (r: Res) => r.status === 0 || r.status === 502 || r.status === 503 || r.status === 504 || (r.error != null && NET_RE.test(r.error.message))
const isJwt = (r: Res) =>
  r.error != null && (r.status === 401 || r.error.code === 'PGRST301' || r.error.code === 'PGRST303' || /jwt/i.test(r.error.message))
const result = (message: string, status: number): Res => ({ data: null, error: { message, details: '', hint: '' }, count: null, status, statusText: '' })
const NET_RESULT = result('Failed to fetch', 0)

// Ağ koptuğu anda yanıt bekleyen istekler de bırakılır (aynaya düşer).
let downWaiters: (() => void)[] = []
function markDown() {
  if (netDown) return
  netDown = true
  const w = downWaiters
  downWaiters = []
  w.forEach((f) => f())
  emit()
}
function markUp() {
  if (netDown) { netDown = false; emit() }
}

// ---------------------------------------------------------------------------
// Oturum yenileme (aynı anda gelen hatalar tek yenileme bekler)
// ---------------------------------------------------------------------------

let refreshing: Promise<'ok' | 'net' | 'dead'> | null = null
function refreshAuth() {
  refreshing ??= (async () => {
    try {
      const { data, error } = await real.auth.refreshSession()
      if (!error && data.session) return 'ok' as const
      if (error && isAuthRetryableFetchError(error)) return 'net' as const
      // Yenileme anahtarı geçersiz: yeniden giriş gerekir. Giden kutusu kullanıcıya bağlı saklanır, silinmez.
      await real.auth.signOut({ scope: 'local' })
      return 'dead' as const
    } catch {
      return 'net' as const
    } finally {
      setTimeout(() => { refreshing = null }, 0)
    }
  })()
  return refreshing
}

// ---------------------------------------------------------------------------
// Çağrıyı çalıştırma
// ---------------------------------------------------------------------------

function build(base: any, calls: Call[]) {
  return calls.reduce((b, [m, a]) => {
    if (typeof b[m] !== 'function') throw new Error(`Çevrimdışı modda desteklenmeyen sorgu: ${m}`)
    return b[m](...a)
  }, base)
}

// Bağlantı var görünüp yanıt gelmiyorsa (zayıf Wi-Fi, oturum kilidi) istek çevrimdışı sayılır. Yazma yine de sunucuya
// ulaşmış olabilir: tekrar gönderimde eklemeler id ile ayıklanır (alreadyApplied), güncelleme/silme zaten tekrarlanabilir.
const TIMEOUT_MS = 12_000
async function runReal(t: Target, calls: Call[]): Promise<Res> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const base = t.kind === 'from' ? real.from(t.table) : real.rpc(t.fn, t.args)
    const late = new Promise<Res>((r) => {
      timer = setTimeout(() => r(result('Failed to fetch (zaman aşımı)', 0)), TIMEOUT_MS)
      if (!netDown) downWaiters.push(() => r(NET_RESULT))
    })
    return await Promise.race([build(base, calls) as Promise<Res>, late])
  } catch (e) {
    return result(e instanceof Error ? e.message : String(e), 0)
  } finally {
    clearTimeout(timer)
  }
}

async function runRealAuth(t: Target, calls: Call[]): Promise<Res> {
  const r = await runReal(t, calls)
  if (!isJwt(r)) return r
  const a = await refreshAuth()
  if (a === 'ok') return runReal(t, calls)
  if (a === 'net') return NET_RESULT
  return { ...result('Oturumun süresi doldu, yeniden giriş yapman gerekiyor.', 401), error: { message: 'Oturumun süresi doldu, yeniden giriş yapman gerekiyor.', code: SESSION_GONE } }
}
const SESSION_GONE = 'OTURUM_YOK'

async function runLocal(t: Target, calls: Call[]): Promise<Res> {
  try {
    const c = createStoreClient(store())
    const base = t.kind === 'from' ? c.from(t.table) : c.rpc(t.fn, t.args)
    return (await build(base, calls)) as Res
  } catch (e) {
    return result(e instanceof Error ? e.message : String(e), 400)
  }
}

const isWrite = (t: Target, calls: Call[]) =>
  t.kind === 'from' ? calls.some(([m]) => WRITE_OPS.has(m)) : WRITE_RPC.has(t.fn)

// Eklemelerde kimliği istemci üretir: aynadaki satır ile veritabanındaki satır aynı id'yi taşır, böylece çevrimdışı
// eklenen bir satır çevrimdışı güncellenip silinebilir; tekrar gönderimde de aynı satır iki kez eklenmez.
function withIds(t: Target, calls: Call[]): Call[] {
  if (t.kind !== 'from' || SPEC[t.table]?.pk.join() !== 'id') return calls
  return calls.map(([m, a]) => {
    if (m !== 'insert') return [m, a]
    const add = (r: Row) => (r && r.id == null ? { ...r, id: crypto.randomUUID() } : r)
    const body = Array.isArray(a[0]) ? a[0].map(add) : add(a[0])
    return [m, [body, ...a.slice(1)]]
  })
}

const useMirror = () => netDown || !navigator.onLine || outbox().length > 0

async function exec(t: Target, rawCalls: Call[]): Promise<Res> {
  if (!user) return runReal(t, rawCalls) // giriş ekranı vb.
  const write = isWrite(t, rawCalls)
  const calls = write ? withIds(t, rawCalls) : rawCalls

  if (!useMirror()) {
    const r = await runRealAuth(t, calls)
    if (!isNet(r)) {
      if (write && !r.error) scheduleMirror()
      return r
    }
    markDown()
  }

  // Çevrimdışı yol
  if (t.kind === 'rpc' && write) return result('İnternet yokken bu işlem yapılamıyor; bağlantı gelince tekrar dene.', 0)
  const r = await runLocal(t, calls)
  if (write && !r.error) {
    saveOutbox([...outbox(), { id: crypto.randomUUID(), target: t, calls, at: new Date().toISOString() }])
    emit()
    void flush()
  }
  return r
}

// supabase.from(...) / supabase.rpc(...) yerine geçen kaydedici: zincirdeki çağrıları toplar, await edilince çalıştırır.
function recorder(t: Target): any {
  const calls: Call[] = []
  const run = () => exec(t, calls)
  const p: any = new Proxy({}, {
    get(_o, prop) {
      if (prop === 'then') return (a?: any, b?: any) => run().then(a, b)
      if (prop === 'catch') return (b?: any) => run().catch(b)
      if (prop === 'finally') return (f?: any) => run().finally(f)
      if (typeof prop === 'symbol') return undefined
      return (...args: any[]) => { calls.push([prop, args]); return p }
    },
  })
  return p
}

// ---------------------------------------------------------------------------
// Ayna
// ---------------------------------------------------------------------------

function scheduleMirror(ms = 4000) {
  if (mirrorTimer) clearTimeout(mirrorTimer)
  mirrorTimer = setTimeout(() => { mirrorTimer = null; void refreshMirror() }, ms)
}

// İsteğe bağlı tablo canlıda henüz yoksa boş sayılır; bütün ayna bırakılmaz.
const yokMu = (e: unknown) => ['PGRST205', '42P01'].includes((e as { code?: string }).code ?? '')

// Başarılı olursa true. Bekleyen çevrimdışı kayıt varken ayna ezilmez (o kayıtlar aynada görünmeye devam etmeli).
async function refreshMirror(retried = false): Promise<boolean> {
  const u = user
  if (!u || outbox().length > 0) return false
  const before = localStorage.getItem(k.outbox(u))
  const from = addDays(todayStr(), -DAYS)
  const out: Record<string, Row[]> = {}
  const jobs = [
    ...DATED.map(async (d) => {
      const lo = d.iso ? parseDate(from).toISOString() : from
      const r = await fetchAllPages<Row>(() =>
        real.from(d.table).select(d.cols ?? '*').gte(d.col, lo).order(d.order ?? 'id', { ascending: true }),
      )
      if (r.error && !(d.optional && yokMu(r.error))) throw r.error
      out[d.table] = r.data
    }),
    ...WHOLE.map(async (w) => {
      const r = await fetchAllPages<Row>(() => real.from(w.table).select('*').order(w.order, { ascending: true }))
      if (r.error && !(w.optional && yokMu(r.error))) throw r.error
      out[w.table] = r.data
    }),
    (async () => {
      const r = await real.rpc('strava_status')
      out._strava_status = r.error ? [] : (r.data as Row[])
    })(),
  ]
  try {
    await Promise.all(jobs)
  } catch (e: any) {
    const msg = String(e?.message ?? e)
    if (NET_RE.test(msg)) markDown()
    else if (!retried && /jwt/i.test(msg) && (await refreshAuth()) === 'ok') return refreshMirror(true)
    return false
  }
  // İndirme sürerken kullanıcı değiştiyse ya da çevrimdışı yazıldıysa bu sonuç eskidir.
  if (user !== u || localStorage.getItem(k.outbox(u)) !== before) return false
  try {
    const st = { prefix: k.mirror(u), user: u }
    for (const [t, rows] of Object.entries(out)) writeLocal(t, rows, st)
    localStorage.setItem(k.mirrorAt(u), new Date().toISOString())
  } catch (e) {
    console.warn('Çevrimdışı kopya kaydedilemedi (tarayıcı depolaması dolu olabilir)', e)
  }
  markUp()
  emit()
  return true
}

export function clearMirror(u: string) {
  const p = k.mirror(u)
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i)
    if (key?.startsWith(p)) localStorage.removeItem(key)
  }
  localStorage.removeItem(k.mirrorAt(u))
}

// ---------------------------------------------------------------------------
// Senkron
// ---------------------------------------------------------------------------

// Eklenen satır zaten varsa (önceki gönderim sunucuya ulaşmış ama yanıt gelmemiş) kayıt tamam sayılır.
async function alreadyApplied(it: Item, r: Res): Promise<boolean> {
  if (r.error?.code !== '23505' || it.target.kind !== 'from') return false
  const ins = it.calls.find(([m]) => m === 'insert')
  if (!ins) return false
  const ids = (Array.isArray(ins[1][0]) ? ins[1][0] : [ins[1][0]]).map((x: Row) => x?.id).filter(Boolean)
  if (!ids.length) return false
  const q = await real.from(it.target.table).select('id').in('id', ids)
  return !q.error && (q.data?.length ?? 0) === ids.length
}

let flushing: Promise<void> | null = null
export function flush(): Promise<void> {
  if (!user || !navigator.onLine) return Promise.resolve()
  flushing ??= (async () => {
    syncing = true
    emit()
    try {
      const work = async () => {
        let sent = 0
        for (;;) {
          const it = outbox()[0]
          if (!it) break
          const r = await runRealAuth(it.target, it.calls)
          if (isNet(r)) { markDown(); return }
          if (r.error?.code === SESSION_GONE) return // yeniden girişten sonra gönderilir
          if (r.error && !(await alreadyApplied(it, r))) saveFailed([...failedList(), { ...it, error: r.error.message }])
          // Başkası (öteki sekme) aynı kaydı çıkarmış olabilir: id ile çıkar.
          saveOutbox(outbox().filter((x) => x.id !== it.id))
          sent++
          markUp()
          emit()
        }
        const ok = await refreshMirror() // bağlantı yoklaması da budur
        if (ok || sent) await queryClient.invalidateQueries()
      }
      // Birden çok sekme açıksa giden kutusunu aynı anda yalnızca biri gönderir.
      if (navigator.locks) await navigator.locks.request('gunluk-senkron', work)
      else await work()
    } finally {
      syncing = false
      flushing = null
      emit()
    }
  })()
  return flushing
}

export function retryFailed() {
  const f = failedList()
  if (!f.length) return
  saveFailed([])
  saveOutbox([...outbox(), ...f.map(({ error: _e, ...it }) => it)])
  emit()
  void flush()
}
export function discardFailed(id: string) {
  saveFailed(failedList().filter((x) => x.id !== id))
  emit()
}

// ---------------------------------------------------------------------------
// Kurulum
// ---------------------------------------------------------------------------

// App, oturum değişince çağırır. null = çıkış / misafir.
export function setOfflineUser(u: string | null) {
  if (user === u) return
  user = u
  netDown = false
  emit()
  if (u) { void probe(); void flush() }
}

// Sunucuya hızlı erişim yoklaması: ulaşılamıyorsa beklemeden çevrimdışına geçilir.
let base = { url: '', key: '' }
async function probe() {
  if (!navigator.onLine) return markDown()
  try {
    await fetch(base.url.replace(/\/$/, '') + '/auth/v1/health', { headers: { apikey: base.key }, signal: AbortSignal.timeout(5000) })
  } catch {
    markDown()
  }
}

// Çevrimdışı açılışta erişim anahtarının süresi dolmuşsa supabase-js oturumu "yok" bildirir, ama yenileme
// anahtarı tarayıcıda durur. O durumda kullanıcı misafire düşürülmez; saklı oturumla çevrimdışı devam eder.
export function storedSession(): Session | null {
  try {
    const key = (real.auth as any).storageKey as string
    const s = JSON.parse(localStorage.getItem(key) ?? 'null')
    return s?.refresh_token && s?.user?.id ? (s as Session) : null
  } catch {
    return null
  }
}

export function createOfflineClient(client: SupabaseClient, url: string, key: string) {
  real = client
  base = { url, key }
  window.addEventListener('online', () => { emit(); void flush() })
  window.addEventListener('offline', () => markDown())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !user) return
    const at = localStorage.getItem(k.mirrorAt(user))
    if (outbox().length || netDown || !at || Date.now() - Date.parse(at) > 10 * 60_000) void flush()
  })
  // Bağlantı yokken ya da bekleyen kayıt varken düzenli yokla.
  setInterval(() => { if (user && (netDown || outbox().length)) void flush() }, 15_000)
  return {
    from: (table: string) => recorder({ kind: 'from', table }),
    rpc: (fn: string, args: Row = {}) => recorder({ kind: 'rpc', fn, args }),
  }
}

// Kullanıcıya gösterim için kısa etiket.
const TABLE_TR: Record<string, string> = {
  weights: 'Kilo', measurements: 'Ölçü', day_flags: 'Gün işareti', foods: 'Besin', meal_entries: 'Yemek',
  meal_templates: 'Şablon', meal_template_items: 'Şablon kalemi', books: 'Kitap', reading_logs: 'Okuma',
  book_notes: 'Kitap notu', reminders: 'Hatırlatma', habits: 'Hedef', habit_logs: 'Hedef kaydı',
  water_logs: 'Su', sleep_logs: 'Uyku', course_plans: 'Ders planı', day_checkins: 'Sabah soruları', gym_workouts: 'Gym defteri', calendar_events: 'Takvim', profiles: 'Profil',
}
const OP_TR: Record<string, string> = { insert: 'ekleme', update: 'düzenleme', upsert: 'kayıt', delete: 'silme' }
export function describe(it: Item): string {
  if (it.target.kind === 'rpc') return it.target.fn
  const op = it.calls.find(([m]) => WRITE_OPS.has(m))?.[0] ?? ''
  const body = it.calls.find(([m]) => m === 'insert' || m === 'upsert' || m === 'update')?.[1][0]
  const date = (Array.isArray(body) ? body[0] : body)?.date
  return [TABLE_TR[it.target.table] ?? it.target.table, OP_TR[op] ?? op, date].filter(Boolean).join(' · ')
}
