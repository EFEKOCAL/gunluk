// Gym defteri (saf; React yok): hareket listesi, "geçen sefer" ve Strava aktivitesiyle eşleştirme.
import { daysBetween, todayStr } from './date'
import { activityDate, type Activity } from './strava'
import { STRENGTH_TYPES } from './sport'
import type { Bolge } from './vucutHaritasi'

export type GymSet = { kg: number | null; tekrar: number | null; rpe: number | null }
export type Hareket = { ad: string; ana: Bolge[]; yan: Bolge[]; sn?: boolean; hedef?: number; hedefKg?: number | null; setler: GymSet[] } // sn: tekrar yerine saniye; hedef, hedefKg: yalnızca öneri, kutuda soluk görünür
export type GymSeans = { id: string; date: string; started_at: string; exercises: Hareket[] }
export type HareketTanimi = Omit<Hareket, 'setler' | 'hedef' | 'hedefKg'> & { grup: string }

const h = (grup: string, ad: string, ana: Bolge[], yan: Bolge[] = [], sn = false): HareketTanimi => ({ grup, ad, ana, yan, ...(sn && { sn }) })
// Bölgeler genel anatomi bilgisi: hareketi asıl yapan ana, yardım eden yan.
export const HAREKETLER: HareketTanimi[] = [
  h('Bacak', 'Squat', ['onbacak', 'kalca', 'diztendon'], ['arkabacak', 'bel']),
  h('Bacak', 'Leg press', ['onbacak', 'kalca', 'diztendon'], ['arkabacak']),
  h('Bacak', 'Lunge', ['onbacak', 'kalca', 'diztendon'], ['arkabacak']),
  h('Bacak', 'Bulgarian split squat', ['onbacak', 'kalca', 'diztendon'], ['arkabacak']),
  h('Bacak', 'Leg extension', ['onbacak', 'diztendon']),
  h('Bacak', 'Leg curl', ['arkabacak']),
  h('Bacak', 'Romanian deadlift', ['arkabacak', 'kalca'], ['bel']),
  h('Bacak', 'Deadlift', ['arkabacak', 'kalca', 'bel'], ['onbacak', 'sirt']),
  h('Bacak', 'Hip thrust', ['kalca'], ['arkabacak']),
  h('Bacak', 'Calf raise (topuk kaldırma)', ['baldir', 'asil']),
  h('Bacak', 'Hip abduction (bacak açma)', ['kalca']),
  h('İtiş', 'Bench press', ['gogus'], ['omuz', 'kol']),
  h('İtiş', 'Incline bench press', ['gogus', 'omuz'], ['kol']),
  h('İtiş', 'Dumbbell press', ['gogus'], ['omuz', 'kol']),
  h('İtiş', 'Chest fly', ['gogus'], ['omuz']),
  h('İtiş', 'Şınav', ['gogus'], ['omuz', 'kol', 'karin']),
  h('İtiş', 'Dips', ['gogus', 'kol'], ['omuz']),
  h('İtiş', 'Overhead press', ['omuz'], ['kol', 'karin']),
  h('İtiş', 'Shoulder press', ['omuz'], ['kol']),
  h('İtiş', 'Lateral raise', ['omuz']),
  h('İtiş', 'Triceps pushdown', ['kol']),
  h('Çekiş', 'Lat pulldown', ['sirt'], ['kol']),
  h('Çekiş', 'Barfiks', ['sirt'], ['kol']),
  h('Çekiş', 'Bentover row', ['sirt'], ['kol', 'bel']),
  h('Çekiş', 'Dumbbell row', ['sirt'], ['kol']),
  h('Çekiş', 'Cable row', ['sirt'], ['kol']),
  h('Çekiş', 'Face pull', ['omuz', 'sirt']),
  h('Çekiş', 'Biceps curl', ['kol']),
  h('Çekiş', 'Hammer curl', ['kol']),
  h('Gövde', 'Plank', ['karin'], ['bel'], true),
  h('Gövde', 'Crunch', ['karin']),
  h('Gövde', 'Leg raise', ['karin']),
  h('Gövde', 'Back extension', ['bel'], ['kalca', 'arkabacak']),
]
// Listede olmayan hareket: kullanıcı yalnızca grubunu seçer.
export const GRUP_BOLGE: Record<string, { ana: Bolge[]; yan: Bolge[] }> = {
  Bacak: { ana: ['onbacak', 'kalca', 'arkabacak'], yan: [] },
  İtiş: { ana: ['gogus', 'omuz'], yan: ['kol'] },
  Çekiş: { ana: ['sirt', 'kol'], yan: [] },
  Gövde: { ana: ['karin'], yan: ['bel'] },
}

const dolu = (s: GymSet) => (s.tekrar ?? 0) > 0
export const doluSetler = (x: Hareket) => x.setler.filter(dolu)
export const setSayisi = (g: GymSeans) => g.exercises.reduce((n, x) => n + doluSetler(x).length, 0)
export const bosMu = (g: GymSeans) => setSayisi(g) === 0

// Hareketin RPE'si: yazılan setlerin ortalaması; hiç yazılmadıysa null.
export function ortRpe(setler: GymSet[]): number | null {
  const r = setler.filter((s) => dolu(s) && s.rpe != null).map((s) => s.rpe!)
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null
}

const sayi = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
// "60 kg × 8, 8, 7"; kilolar farklıysa "60 × 8, 65 × 6".
export function setYazisi(x: Hareket): string {
  const s = doluSetler(x)
  const birim = x.sn ? ' sn' : ''
  if (!s.length) return ''
  if (s.every((y) => y.kg === s[0].kg)) return (s[0].kg ? `${sayi(s[0].kg)} kg × ` : '') + s.map((y) => y.tekrar).join(', ') + birim
  return s.map((y) => (y.kg ? `${sayi(y.kg)} × ` : '') + y.tekrar).join(', ') + birim
}

export const rpeYaz = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 })
// Tek satır: "60 kg · RPE 7,5"; kilolar farklıysa "50–70 kg", kilosuzsa set sayısı.
export function hareketOzeti(x: Hareket): string {
  const s = doluSetler(x)
  if (!s.length) return ''
  const kg = s.map((y) => y.kg ?? 0)
  const [az, cok] = [Math.min(...kg), Math.max(...kg)]
  const rpe = ortRpe(s)
  return [cok > 0 && (az === cok ? `${sayi(cok)} kg` : `${sayi(az)}–${sayi(cok)} kg`), `${s.length} set`, rpe != null && `RPE ${rpeYaz(rpe)}`].filter(Boolean).join(' · ')
}

// Aynı hareketin bu seanstan önceki son kaydı. seanslar sırasız olabilir.
export function gecenSefer(seanslar: GymSeans[], simdi: Pick<GymSeans, 'id' | 'started_at'>, ad: string): { date: string; hareket: Hareket } | null {
  let en: { t: string; date: string; hareket: Hareket } | null = null
  for (const g of seanslar) {
    if (g.id === simdi.id || Date.parse(g.started_at) >= Date.parse(simdi.started_at)) continue
    const x = g.exercises.find((y) => y.ad === ad && doluSetler(y).length)
    if (x && (!en || Date.parse(g.started_at) > Date.parse(en.t))) en = { t: g.started_at, date: g.date, hareket: x }
  }
  return en
}

const agirlikMi = (a: Activity) => STRENGTH_TYPES.includes(a.sport_type) || a.sport_type === 'Workout' || a.sport_type === 'HighIntensityIntervalTraining'

// Aynı günün seansı ile Strava aktivitesi; birden çoksa başlangıç saati en yakın çift önce. Seans kimliği → aktivite.
export function eslestir(acts: Activity[], seanslar: GymSeans[]): Map<string, Activity> {
  const ciftler: { g: GymSeans; a: Activity; fark: number }[] = []
  for (const a of acts) {
    if (!agirlikMi(a)) continue
    for (const g of seanslar) if (g.date === activityDate(a) && !bosMu(g)) ciftler.push({ g, a, fark: Math.abs(Date.parse(g.started_at) - new Date(a.start_date_local).getTime()) })
  }
  const out = new Map<string, Activity>()
  const alinan = new Set<number>()
  for (const { g, a } of ciftler.sort((x, y) => x.fark - y.fark)) {
    if (out.has(g.id) || alinan.has(a.id)) continue
    out.set(g.id, a)
    alinan.add(a.id)
  }
  return out
}

// Bölge başına iş: çalışma seti sayısı ve tükenişe yakın mıydı (hareketin ortalama RPE'si 9+). Ana hareket 1, yardımcı yarım set: 67 çalışmalık 2026 meta-regresyonunda kanıtı en güçlü sayım, doi 10.1007/s40279-025-02344-w.
// RPE 5 ve altı ısınma sayılır; RPE yazılmamışsa set sayılır ama "zor" denmez.
export type GymYuk = { w: number; set: number; zor: boolean }
export function gymBolgeleri(g: GymSeans): Partial<Record<Bolge, GymYuk>> {
  const out: Partial<Record<Bolge, GymYuk>> = {}
  for (const x of g.exercises) {
    const setler = doluSetler(x).filter((s) => s.rpe == null || s.rpe >= 6)
    if (!setler.length) continue
    const zor = (ortRpe(setler) ?? 0) >= 9
    const ekle = (b: Bolge, w: number) => { const e = out[b]; out[b] = { w: Math.max(e?.w ?? 0, w), set: (e?.set ?? 0) + setler.length * w, zor: Boolean(e?.zor) || (zor && w === 1) } }
    x.ana.forEach((b) => ekle(b, 1))
    x.yan.forEach((b) => ekle(b, 0.5))
  }
  return out
}

// ---- Program: Ağırsağlam 5x5 (agirsaglam.com/fitness-antrenman-programlari, 26 Aralık 2026'da okundu) ----
// Haftada 3 gün, arada en az bir gün boş. Bütün setler tam ve RPE 9'u geçmediyse sonraki sefer 2,5 kg (deadlift 5 kg) artar;
// olmadıysa aynı kilo; üst üste 3 kez olmazsa kilo biraz düşer (sayfadaki örnek 80 → 70).

type ProgramHareketi = { ad: string; set: number; tekrar: number; artis: number }
const ph = (ad: string, set = 5, artis = 2.5): ProgramHareketi => ({ ad, set, tekrar: 5, artis })
export const PROGRAM = {
  ad: 'Ağırsağlam 5x5',
  url: 'https://www.agirsaglam.com/fitness-antrenman-programlari/',
  gunler: [
    [ph('Squat'), ph('Bench press'), ph('Barfiks')],
    [ph('Squat'), ph('Overhead press'), ph('Deadlift', 1, 5), ph('Dips')],
    [ph('Squat'), ph('Bench press'), ph('Bentover row')],
  ],
}
export const EK_AGIRLIK = ['Barfiks', 'Dips', 'Şınav'] // kg = vücut ağırlığına eklenen

// Yerine yapılabilecekler: ilk üçü (leg press, dumbbell press, lat pulldown) programın kendi önerisi.
export const ALTERNATIF: Record<string, string[]> = {
  Squat: ['Leg press', 'Lunge', 'Bulgarian split squat'],
  'Bench press': ['Dumbbell press', 'Şınav', 'Incline bench press'],
  Barfiks: ['Lat pulldown', 'Cable row'],
  'Overhead press': ['Shoulder press'],
  Deadlift: ['Romanian deadlift', 'Hip thrust'],
  Dips: ['Triceps pushdown', 'Şınav'],
  'Bentover row': ['Dumbbell row', 'Cable row'],
}
export const alternatifler = (ad: string): string[] => {
  if (ALTERNATIF[ad]) return ALTERNATIF[ad]
  const asil = Object.keys(ALTERNATIF).find((k) => ALTERNATIF[k].includes(ad))
  if (asil) return [asil, ...ALTERNATIF[asil].filter((x) => x !== ad)]
  const t = HAREKETLER.find((x) => x.ad === ad)
  return t ? HAREKETLER.filter((x) => x.ad !== ad && x.ana[0] === t.ana[0]).map((x) => x.ad).slice(0, 5) : []
}
const yeriniTutan = (x: ProgramHareketi, g: GymSeans) => g.exercises.filter((y) => doluSetler(y).length && (y.ad === x.ad || ALTERNATIF[x.ad].includes(y.ad)))

const yeniden = (seanslar: GymSeans[]) => [...seanslar].sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))

// Seans programın hangi günüydü: hareketlerin (ya da yerine yapılanların) en az %60'ı tutuyorsa.
function programGunu(g: GymSeans): number | null {
  const puan = PROGRAM.gunler.map((gun) => gun.filter((x) => yeriniTutan(x, g).length).length / gun.length)
  const en = Math.max(...puan)
  return en >= 0.6 ? puan.indexOf(en) : null
}
export function siradakiGun(seanslar: GymSeans[]): number {
  for (const g of yeniden(seanslar)) {
    const n = programGunu(g)
    if (n != null) return (n + 1) % PROGRAM.gunler.length
  }
  return 0
}

export type KiloOnerisi = { kg: number | null; neden: 'ilk' | 'arttı' | 'aynı' | 'düştü' | 'ara' }
const ARA_GUN = 28 // varsayım: bu kadar gün yapılmayan harekette kilo artmaz, düşürülerek başlanır
// Setler farklı kilolarda olabilir. Bütün setleri hedef tekrarla kaldırdığın en yüksek kilo tamam sayılır; tek denemelik ağır set öneriyi yükseltmez.
export function kiloOnerisi(seanslar: GymSeans[], x: ProgramHareketi): KiloOnerisi {
  const gecmis = yeniden(seanslar).map((g) => g.exercises.find((y) => y.ad === x.ad)).filter((y): y is Hareket => !!y && doluSetler(y).length > 0).map((y) => {
    const tam = doluSetler(y).filter((s) => s.tekrar! >= x.tekrar).map((s) => s.kg ?? 0).sort((a, b) => b - a)
    if (tam.length >= x.set) return { kg: tam[x.set - 1], tamam: (ortRpe(y.setler) ?? 0) <= 9 }
    // Tamamlanmadı: en çok kullanılan kilo (eşitse ağırı)
    const say = new Map<number, number>()
    doluSetler(y).forEach((s) => say.set(s.kg ?? 0, (say.get(s.kg ?? 0) ?? 0) + 1))
    return { kg: [...say].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0], tamam: false }
  })
  if (!gecmis.length) return { kg: null, neden: 'ilk' }
  const { kg, tamam } = gecmis[0]
  const sonGun = yeniden(seanslar).find((g) => g.exercises.some((y) => y.ad === x.ad && doluSetler(y).length > 0))!.date
  const azalt = Math.round((kg * 0.875) / 2.5) * 2.5
  if (daysBetween(sonGun, todayStr()) > ARA_GUN) return { kg: azalt || null, neden: 'ara' }
  if (tamam) return { kg: kg + x.artis, neden: 'arttı' }
  const takildi = kg > 0 && gecmis.length >= 3 && gecmis.slice(0, 3).every((y) => !y.tamam && y.kg === kg)
  return takildi ? { kg: azalt, neden: 'düştü' } : { kg: kg || null, neden: 'aynı' }
}

// Günün hareketleri: geçen sefer yerine başka hareket yaptıysan (ör. barfiks yerine lat pulldown) o gelir, ikisini de yaptıysan ikisi de.
export function gunPlani(seanslar: GymSeans[], gun: number): { x: ProgramHareketi; oneri: KiloOnerisi }[] {
  const son = yeniden(seanslar).find((g) => programGunu(g) === gun)
  return PROGRAM.gunler[gun].flatMap((x) => {
    const yapilan = son ? yeriniTutan(x, son) : []
    const liste = yapilan.length ? yapilan.map((y) => ({ ...x, ad: y.ad, set: yapilan.length > 1 ? doluSetler(y).length : x.set })) : [x]
    return liste.map((y) => ({ x: y, oneri: kiloOnerisi(seanslar, y) }))
  })
}
export const tanimi = (ad: string): Omit<Hareket, 'setler'> => {
  const { grup: _g, ...t } = HAREKETLER.find((y) => y.ad === ad)!
  return t
}
export const bosSet = (): GymSet => ({ kg: null, tekrar: null, rpe: null })
export const gunHareketleri = (seanslar: GymSeans[], gun: number): Hareket[] =>
  gunPlani(seanslar, gun).map(({ x, oneri }) => ({ ...tanimi(x.ad), hedef: x.tekrar, hedefKg: oneri.kg, setler: Array.from({ length: x.set }, bosSet) }))

// Harita ve haftalık sayaç için: eşleşen aktiviteye bölgeler eklenir, Strava'ya düşmemiş seans ayrı satır olur. Seans iki kez sayılmaz.
export function gymlaBirlestir(acts: Activity[], seanslar: GymSeans[]): Activity[] {
  const dolular = seanslar.filter((g) => !bosMu(g))
  if (!dolular.length) return acts
  const es = eslestir(acts, dolular)
  const bolge = new Map([...es].map(([id, a]) => [a.id, gymBolgeleri(dolular.find((g) => g.id === id)!)]))
  const yalniz = dolular.filter((g) => !es.has(g.id)).map((g, i): Activity => ({
    id: -1 - i, name: 'Gym defteri', sport_type: 'WeightTraining', start_date_local: `${g.date}T12:00:00`, distance_m: null, moving_time_s: null,
    avg_speed: null, avg_hr: null, calories: null, elevation_gain_m: null, hr_zones: [], gym: gymBolgeleri(g),
  }))
  return [...acts.map((a) => (bolge.has(a.id) ? { ...a, gym: bolge.get(a.id) } : a)), ...yalniz].sort((a, b) => b.start_date_local.localeCompare(a.start_date_local))
}

// Strava'dan gelmiş ama defteri olmayan son ağırlık seansları (14 gün).
export function defteriOlmayan(acts: Activity[], seanslar: GymSeans[], from: string): Activity[] {
  const es = new Set([...eslestir(acts, seanslar).values()].map((a) => a.id))
  return acts.filter((a) => STRENGTH_TYPES.includes(a.sport_type) && activityDate(a) >= from && !es.has(a.id))
}
