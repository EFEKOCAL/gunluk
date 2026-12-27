// Vücut haritası (saf; React yok). İki ayrı soru:
// 1) Şu an: son 7 günde hangi bölge ne kadar iş yaptı. 2) Gelişim: o bölge, değişimin görülebildiği süre kadar düzenli çalıştı mı.
// Ölçüm değil. Süreler ve kurallar değişirse pages/nasil/icerik.ts de değişmeli.
import { addDays, daysBetween, weekStart } from './date'
import { ALL_RUN_TYPES, STRENGTH_TYPES, bacakGunu, sertGun, zoneBounds, zoneSecs } from './sport'
import { SPEED_TYPES, activityDate, type Activity } from './strava'

export type Bolge =
  | 'kalp' | 'omuz' | 'gogus' | 'kol' | 'karin' | 'sirt' | 'bel' | 'kalca' | 'onbacak' | 'arkabacak' | 'baldir'
  | 'diztendon' | 'asil' | 'kaval'
export type Tur = 'kalp' | 'kas' | 'tendon' | 'kemik'

export const BOLGELER: { id: Bolge; ad: string; tur: Tur }[] = [
  { id: 'kalp', ad: 'Kalp', tur: 'kalp' },
  { id: 'baldir', ad: 'Baldır', tur: 'kas' },
  { id: 'onbacak', ad: 'Ön bacak', tur: 'kas' },
  { id: 'arkabacak', ad: 'Arka bacak', tur: 'kas' },
  { id: 'kalca', ad: 'Kalça', tur: 'kas' },
  { id: 'karin', ad: 'Karın', tur: 'kas' },
  { id: 'bel', ad: 'Bel', tur: 'kas' },
  { id: 'sirt', ad: 'Sırt', tur: 'kas' },
  { id: 'gogus', ad: 'Göğüs', tur: 'kas' },
  { id: 'omuz', ad: 'Omuz', tur: 'kas' },
  { id: 'kol', ad: 'Kol', tur: 'kas' },
  { id: 'asil', ad: 'Aşil tendonu', tur: 'tendon' },
  { id: 'diztendon', ad: 'Diz tendonu', tur: 'tendon' },
  { id: 'kaval', ad: 'Kaval kemiği', tur: 'kemik' },
]

type Agirlik = Partial<Record<Bolge, number>>

// İki kademe var: ana bölge 1, yardımcı bölge yarım (Strava'nın kas haritasındaki kural). Daha ince pay yazılmaz, dayanağı yok.
// Koşuda baldır ve ön bacak ana (Hamner 2010), bisiklette ön bacak ana, baldır yardımcı (Ericson 1985). Öbür sporlar genel anatomi bilgisi.
const pay = (ana: Bolge[], yardimci: Bolge[] = []): Agirlik => Object.fromEntries([...ana.map((b) => [b, 1]), ...yardimci.map((b) => [b, 0.5])])
const KOSU = pay(['baldir', 'onbacak'], ['kalca', 'arkabacak'])
const YURUYUS = pay(['baldir'], ['kalca', 'onbacak', 'arkabacak'])
const BISIKLET = pay(['onbacak'], ['kalca', 'baldir', 'arkabacak'])
const YUZME = pay(['sirt', 'omuz'], ['kol', 'gogus', 'karin'])
const KUREK = pay(['sirt', 'onbacak'], ['kalca', 'arkabacak', 'kol', 'bel'])
const KAYAK = pay(['onbacak'], ['kalca', 'arkabacak'])
const KUZEY_KAYAGI = pay(['sirt', 'kol'], ['omuz', 'karin', 'kalca', 'onbacak', 'baldir'])
const TUR_KAYAGI = pay(['kalca', 'onbacak'], ['baldir', 'arkabacak'])
const PATEN = pay(['kalca', 'onbacak'], ['arkabacak', 'baldir'])
const MERDIVEN = pay(['kalca', 'onbacak'], ['baldir', 'arkabacak'])
const ELIPTIK = pay(['onbacak'], ['kalca', 'arkabacak', 'baldir'])
const KANO = pay(['sirt'], ['omuz', 'kol', 'karin'])
const TIRMANIS = pay(['kol', 'sirt'], ['omuz', 'karin'])
const SORF = pay([], ['sirt', 'omuz', 'kol', 'karin', 'onbacak'])
const EL_BISIKLETI = pay(['kol', 'omuz'], ['gogus', 'sirt'])
const DANS = pay([], ['baldir', 'onbacak', 'kalca', 'karin'])
const KARMA = pay(['onbacak', 'kalca'], ['arkabacak', 'baldir', 'karin', 'sirt', 'omuz', 'kol', 'gogus'])
const YOGA = pay([], ['karin', 'bel'])
const MASA_TENISI = pay([], ['kol', 'baldir', 'onbacak'])

const YURUYUS_TURLERI = ['Walk', 'Hike', 'Snowshoe', 'Golf']
const SAHA_TURLERI = ['Soccer', 'Basketball', 'Volleyball', 'Tennis', 'Padel', 'Pickleball', 'Badminton', 'Squash', 'Racquetball', 'Cricket']

// Strava'nın resmî tür listesindeki (developers.strava.com, SportType, Aralık 2026) bütün hareketli türler.
// Ağırlık türleri burada yok: onların bölgesi seansın adından ya da kullanıcının seçiminden gelir.
const TUR_AGIRLIK: Record<string, Agirlik> = {
  ...Object.fromEntries(ALL_RUN_TYPES.map((t) => [t, KOSU])),
  ...Object.fromEntries(YURUYUS_TURLERI.map((t) => [t, YURUYUS])),
  ...Object.fromEntries(SAHA_TURLERI.map((t) => [t, KOSU])),
  ...Object.fromEntries([...SPEED_TYPES, 'Velomobile'].map((t) => [t, BISIKLET])),
  EMountainBikeRide: BISIKLET,
  AlpineSki: KAYAK, Snowboard: KAYAK, NordicSki: KUZEY_KAYAGI, RollerSki: KUZEY_KAYAGI, BackcountrySki: TUR_KAYAGI,
  IceSkate: PATEN, InlineSkate: PATEN, Skateboard: DANS,
  Swim: YUZME, Rowing: KUREK, VirtualRow: KUREK, Canoeing: KANO, Kayaking: KANO, StandUpPaddling: KANO,
  Surfing: SORF, Kitesurf: SORF, Windsurf: SORF, Sail: SORF, RockClimbing: TIRMANIS,
  Handcycle: EL_BISIKLETI, Wheelchair: EL_BISIKLETI, StairStepper: MERDIVEN, Elliptical: ELIPTIK,
  Dance: DANS, HighIntensityIntervalTraining: KARMA, HybridRacing: KARMA, Yoga: YOGA, Pilates: YOGA, TableTennis: MASA_TENISI,
}
// Nabız yoksa süresinin yarısı sayılanlar: motor, iniş, bekleme ya da rahat tempo payı yüksek.
const HAFIF_TURLER = [...YURUYUS_TURLERI, 'AlpineSki', 'BackcountrySki', 'NordicSki', 'Snowboard', 'EBikeRide', 'EMountainBikeRide', 'Yoga', 'Pilates', 'TableTennis', 'Sail', 'Surfing', 'Skateboard', 'RockClimbing', 'Cricket', 'Dance']

const kasAgirligi = (t: string): Agirlik => TUR_AGIRLIK[t] ?? {}

// Strava'nın sonradan ekleyebileceği, burada tanımı olmayan türler (son 1 yıl): haritada sessizce kaybolmasın.
export function tanimsizTurler(acts: Activity[], bugun: string): string[] {
  const bas = addDays(bugun, -365)
  return [...new Set(acts.filter((a) => activityDate(a) >= bas && !TUR_AGIRLIK[a.sport_type] && !kuvvetMi(a)).map((a) => a.sport_type))]
}

// Nabızsız aktivitenin dakika başına yoğunluğu: aynı türden nabızlı en az 5 aktiviten varsa onların ortancası, yoksa varsayılan.
const aile = (t: string) => (t === 'EMountainBikeRide' ? 'EBikeRide' : t === 'TrailRun' || t === 'VirtualRun' ? 'Run' : t)
const esdeger = (z: number[]) => (z[1] + z[2] + 2 * (z[3] + z[4])) / 60 // yüksek yoğunluk iki kat (DSÖ 2020)
export function kisiselYogunluk(acts: Activity[]): Map<string, number> {
  const m = new Map<string, number[]>()
  for (const a of acts) {
    const dk = (a.moving_time_s ?? 0) / 60
    if (!a.hr_zones?.length || dk < 10) continue
    m.set(aile(a.sport_type), [...(m.get(aile(a.sport_type)) ?? []), esdeger(zoneSecs(a, null)!) / dk])
  }
  const out = new Map<string, number>()
  m.forEach((xs, t) => { if (xs.length >= 5) out.set(t, Math.min(1.5, Math.max(0.2, xs.sort((x, y) => x - y)[xs.length >> 1]))) })
  return out
}

// ---- Ağırlık seansı: Strava hangi hareketin yapıldığını göndermez; addan okunur ya da kullanıcı seçer ----

export type Seans = 'bacak' | 'itis' | 'cekis' | 'karin' | 'tum' | 'yok'
export const SEANSLAR: { id: Seans; ad: string }[] = [
  { id: 'bacak', ad: 'Bacak' },
  { id: 'itis', ad: 'İtiş (göğüs, omuz)' },
  { id: 'cekis', ad: 'Çekiş (sırt, kol)' },
  { id: 'karin', ad: 'Karın' },
  { id: 'tum', ad: 'Tüm vücut' },
  { id: 'yok', ad: 'Kuvvet değildi' },
]
const SEANS_AGIRLIK: Record<Seans, Agirlik> = {
  bacak: pay(['onbacak', 'kalca', 'arkabacak', 'diztendon'], ['baldir', 'bel']),
  itis: pay(['gogus', 'omuz'], ['kol']),
  cekis: pay(['sirt', 'kol']),
  karin: pay(['karin'], ['bel']),
  tum: pay(['onbacak', 'kalca', 'arkabacak', 'diztendon', 'gogus', 'omuz', 'sirt', 'kol', 'karin'], ['baldir', 'bel']),
  yok: {},
}

export function seansTahmini(ad: string | null): Seans | null {
  const t = (ad ?? '').toLocaleLowerCase('tr-TR').replace(/i̇/g, 'i')
  if (/tüm vücut|full ?body/.test(t)) return 'tum'
  const bulunan = ([
    ['bacak', /bacak|squat|(^|[^\p{L}])legs?($|[^\p{L}])/u],
    ['itis', /itiş|göğüs|omuz|bench|(^|[^\p{L}])(push|chest)($|[^\p{L}])/u],
    ['cekis', /çekiş|sırt|(^|[^\p{L}])(pull|back)($|[^\p{L}])/u],
    ['karin', /karın|(^|[^\p{L}])(core|abs)($|[^\p{L}])/u],
  ] as [Seans, RegExp][]).filter(([, r]) => r.test(t))
  return bulunan.length === 1 ? bulunan[0][0] : null // birden çok bölge geçiyorsa kullanıcıya sorulur
}

export const kuvvetMi = (a: Activity) => STRENGTH_TYPES.includes(a.sport_type) || a.sport_type === 'Workout' || a.sport_type === 'PhysicalTherapy'
export type SeansSecimi = Record<string, Seans>
export const SECIM_KEY = 'spor_kuvvet_bolge' // data/cihazKaydi.ts listesinde: hesaba göre ayrılır
export function secimOku(): SeansSecimi {
  try {
    const v = JSON.parse(localStorage.getItem(SECIM_KEY) ?? '{}')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
  } catch {
    return {}
  }
}
const seansi = (a: Activity, secim: SeansSecimi): Seans | null => secim[a.id] ?? seansTahmini(a.name)

// ---- Bir aktivitenin bölgelere katkısı (1 = bir haftalık hedefin tamamı) ----

const HAFTA_DK = 150 // DSÖ alt sınırı: haftada 150 dk orta yoğunluk
const HAFTA_KM = 20 // varsayım; Aşil çalışmasındaki koşucular haftada 20 km'nin üstündeydi
const HAFTA_SEANS = 2 // DSÖ: haftada en az 2 kuvvet günü
const HAFTA_SET = 10 // gym defteri varsa: kas başına haftada 10+ set (Schoenfeld 2017)

// w: bölge payı (ana 1, yardımcı yarım), v: haftalık hedefin ne kadarı, dk: orta tempo eşdeğeri dakika (tendonda koşu dakikası).
type Katki = { b: Bolge; w: number; v: number; dk: number; kuvvet: boolean; zor?: boolean } // zor: tükenişe yakın set (RPE 9+)

// İki yük ayrı tutulur (Impellizzeri 2019). İç yük, kişinin zorlanması: kalp ve kas, nabızdan. Dış yük, yapılan iş: tendon ve kemik, koşulan
// mesafeden. Hız ve eğimin yükü değiştirdiği biliniyor ama kişiye uygulanacak güvenilir bir katsayı yok; bu yüzden bilerek hesaba girmez.
function katkilar(a: Activity, bounds: ReturnType<typeof zoneBounds>, secim: SeansSecimi, yogunluk: Map<string, number>): Katki[] {
  const out: Katki[] = []
  const t = a.sport_type
  const z = zoneSecs(a, bounds)
  // Nabız yoksa süreden ve kendi alışılmış yoğunluğundan.
  const dk = z ? esdeger(z) : ((a.moving_time_s ?? 0) / 60) * (yogunluk.get(aile(t)) ?? (HAFIF_TURLER.includes(t) ? 0.5 : 1))
  const v = dk / HAFTA_DK

  const kas = kasAgirligi(t)
  const kuvvet = kuvvetMi(a)
  if (z || Object.keys(kas).length) {
    const w = kuvvet ? 0.5 : 1 // ağırlıkta nabız, aynı ölçüde dayanıklılık çalışması demek değil
    out.push({ b: 'kalp', w, v: v * w, dk: dk * w, kuvvet: false })
  }
  for (const [b, w] of Object.entries(kas) as [Bolge, number][]) out.push({ b, w, v: v * w, dk, kuvvet: false })

  // Tendon ve kemiği yalnızca koşu ısıtır: yürüyüşün koşuya ne kadar hazırladığı bilinmiyor, hazırmış gibi göstermesin.
  // Koşunun diz tendonunu geliştirdiğine dair kanıt Aşil'dekinden zayıf: yardımcı sayılır.
  if (ALL_RUN_TYPES.includes(t)) {
    const yuk = (a.distance_m ?? 0) / 1000 / HAFTA_KM
    const kosuDk = (a.moving_time_s ?? 0) / 60
    for (const [b, w] of [['asil', 1], ['kaval', 1], ['diztendon', 0.5]] as [Bolge, number][]) out.push({ b, w, v: yuk * w, dk: kosuDk, kuvvet: false })
  }

  // Gym defteri varsa gerçek hareketler, yoksa seansın adı ya da kullanıcının seçtiği bölge.
  const s = kuvvet ? seansi(a, secim) : null
  if (a.gym) for (const [b, y] of Object.entries(a.gym) as [Bolge, NonNullable<Activity['gym']>[string]][]) out.push({ b, w: y.w, v: y.set / HAFTA_SET, dk: 0, kuvvet: true, zor: y.zor })
  else if (s) for (const [b, w] of Object.entries(SEANS_AGIRLIK[s]) as [Bolge, number][]) out.push({ b, w, v: w / HAFTA_SEANS, dk: 0, kuvvet: true })
  return out.filter((k) => k.v > 0)
}

// ---- Şu an: son 7 günün işi, haftalık hedefe göre ----

export type Seviye = 'yok' | 'soguk' | 'serin' | 'ilik' | 'sicak' // renk basamağı; iki görünümde adı farklı
export const SEVIYE_AD: Record<Seviye, string> = { yok: 'Kayıt yok', soguk: 'Soğuk', serin: 'Az', ilik: 'Orta', sicak: 'Sıcak' }
export function seviye(x: number): Exclude<Seviye, 'yok'> {
  return x < 0.25 ? 'soguk' : x < 0.5 ? 'serin' : x < 0.75 ? 'ilik' : 'sicak' // hedefin çeyrekleri
}

// ---- Gelişim: aşama ----

export const ASAMA_AD: Record<Seviye, string> = { yok: 'Kayıt yok', soguk: 'Başlamadı', serin: 'Birikiyor', ilik: 'Değişim başlamış olabilir', sicak: 'Yerleşiyor' }
export const ASAMA_KISA: Record<Seviye, string> = { ...ASAMA_AD, ilik: 'Değişim olası' }

// Düzenli hafta: en az 2 gün, günde en az 20 dk. Kondisyonu korumanın alt sınırı haftada 2 seans, 13–26 dk (Spiering 2021).
// Yardımcı bölge de gün sayılır ama yalnızca yardımcı olarak çalışan bölge "yerleşiyor" aşamasına çıkmaz.
const HAFTA_GUN = 2
const EN_AZ_DK = 20
const PENCERE_HAFTA = 52
// Kaç düzenli haftada: [değişim görülebilir, yerleşiyor]. Kas ve kalp: kılcal damar artışı ilk 4 haftada, çalışmaların çoğu 6–13 hafta.
// Tendon: sertleşme 3. ayda belirginleşti (Kubo 2010, 2012). Kemik için tendonla aynı süre ve 26 hafta uygulamanın varsayımı.
export const ESIK: Record<Tur | 'hiz', [number, number]> = { kalp: [4, 12], kas: [4, 12], tendon: [12, 26], kemik: [12, 26], hiz: [6, 12] }

export type Ilerleme = { hafta: number; toplam: number; asama: Exclude<Seviye, 'yok'>; esik: [number, number] } // toplam: son 52 haftanın kaçı düzenli

// gunler: kaç gün önce → o günün payı (ana 1, yardımcı yarım). Düzenli hafta 1 ekler, eksik hafta kayip kadar götürür: kazanç, geldiğinden
// hızlı kayboluyor (tendonda 3 ayda gelen 1–2 ayda gitti). Üst sınırdaki pay, iki haftalık aranın yerleşmiş olanı düşürmemesi içindir.
export function ilerleme(gunler: Map<number, number>, esik: [number, number], kayip = 2): Ilerleme {
  let hafta = 0
  let toplam = 0
  let ana = 0 // son haftalarda ana bölge olarak çalıştığı düzenli hafta
  for (let h = PENCERE_HAFTA - 1; h >= 0; h--) {
    const paylar = Array.from({ length: 7 }, (_, d) => gunler.get(h * 7 + d) ?? 0).filter(Boolean)
    if (paylar.length >= HAFTA_GUN) {
      hafta = Math.min(esik[1] + 2 * kayip, hafta + 1)
      toplam++
      if (h < esik[1] && paylar.filter((x) => x === 1).length >= HAFTA_GUN) ana++
    } else hafta = Math.max(0, hafta - kayip)
  }
  const yerlesti = hafta >= esik[1] && ana >= esik[1] / 2
  return { hafta, toplam, esik, asama: yerlesti ? 'sicak' : hafta >= esik[0] ? 'ilik' : hafta > 0 ? 'serin' : 'soguk' }
}

export type BolgeDurumu = Omit<Ilerleme, 'hafta' | 'asama'> & {
  id: Bolge; ad: string; tur: Tur
  simdi: number; simdiSeviye: Seviye // son 7 gün
  duzenli: number; asama: Seviye // gelişim
  hareketGun: number; kuvvetGun: number // son 28 günde bu bölgeyi çalıştıran günler
  zorlandi: boolean // bugün ya da dün tükenişe yakın ağırlık seti
}

export function vucutHaritasi(acts: Activity[], secim: SeansSecimi, bugun: string): BolgeDurumu[] {
  const bounds = zoneBounds(acts)
  const yogunluk = kisiselYogunluk(acts)
  type Gun = { v: number; dk: number; w: number; kuvvet: number } // w: hareketin payı, kuvvet: ağırlığın payı
  const bolgeler = new Map<Bolge, Map<number, Gun>>()
  const zor = new Set<Bolge>()
  for (const a of acts) {
    const once = daysBetween(activityDate(a), bugun)
    if (once < 0 || once >= PENCERE_HAFTA * 7) continue
    for (const k of katkilar(a, bounds, secim, yogunluk)) {
      if (k.zor && once < 2) zor.add(k.b)
      const gunler = bolgeler.get(k.b) ?? new Map<number, Gun>()
      bolgeler.set(k.b, gunler)
      const g = gunler.get(once) ?? { v: 0, dk: 0, w: 0, kuvvet: 0 }
      gunler.set(once, { v: g.v + k.v, dk: g.dk + k.dk, w: k.kuvvet ? g.w : Math.max(g.w, k.w), kuvvet: k.kuvvet ? Math.max(g.kuvvet, k.w) : g.kuvvet })
    }
  }
  return BOLGELER.map(({ id, ad, tur }) => {
    const pay = new Map<number, number>()
    let simdi = 0
    let hareketGun = 0
    let kuvvetGun = 0
    let iz = false
    bolgeler.get(id)?.forEach((g, once) => {
      const hareket = g.dk >= EN_AZ_DK ? g.w : 0
      if (hareket || g.kuvvet) pay.set(once, Math.max(hareket, g.kuvvet))
      if (once < 7) simdi += g.v
      if (once < 28) { if (hareket) hareketGun++; if (g.kuvvet) kuvvetGun++ }
      if (once < 182) iz = true // yarım yıldan eski iz kayıt sayılmaz
    })
    const { hafta, asama, ...i } = ilerleme(pay, ESIK[tur], tur === 'tendon' || tur === 'kemik' ? 3 : 2)
    return { id, ad, tur, simdi, simdiSeviye: iz ? seviye(simdi) : 'yok', duzenli: hafta, asama: iz ? asama : 'yok', hareketGun, kuvvetGun, zorlandi: zor.has(id), ...i }
  })
}

// Bütün vücuda ait nitelikler; tek bir kasa boyanmaz.
// Hız: günde en az 10 dk 4.–5. bölge. İnterval çalışmaları 6–13 hafta sürüyor, seansta en az 10 dk sert iş var (Bacon 2013).
export function nitelikler(acts: Activity[], bugun: string): { dayaniklilik: Ilerleme; hiz: Ilerleme } {
  const bounds = zoneBounds(acts)
  const yogunluk = kisiselYogunluk(acts)
  const dk = new Map<number, number>()
  const sert = new Map<number, number>()
  for (const a of acts) {
    const once = daysBetween(activityDate(a), bugun)
    if (once < 0 || once >= PENCERE_HAFTA * 7) continue
    const kalp = katkilar(a, bounds, {}, yogunluk).find((k) => k.b === 'kalp')
    if (kalp && !kuvvetMi(a)) dk.set(once, (dk.get(once) ?? 0) + kalp.dk)
    if (a.hr_zones?.length) sert.set(once, (sert.get(once) ?? 0) + a.hr_zones.slice(3, 5).reduce((s, z) => s + z.time, 0) / 60)
  }
  const gunler = (m: Map<number, number>, enAz: number) => new Map([...m].filter(([, x]) => x >= enAz).map(([d]) => [d, 1]))
  return { dayaniklilik: ilerleme(gunler(dk, EN_AZ_DK), ESIK.kalp), hiz: ilerleme(gunler(sert, 10), ESIK.hiz) }
}

// Son aktivitelerin haritaya kattığı: en çok çalışandan aza. payi: haftalık hedefin ne kadarı (0–1+).
export function sonKatkilar(acts: Activity[], secim: SeansSecimi, n: number): { a: Activity; nabizli: boolean; bolgeler: { ad: string; tur: Tur; payi: number }[] }[] {
  const bounds = zoneBounds(acts)
  const yogunluk = kisiselYogunluk(acts)
  return acts.slice(0, n).map((a) => {
    const m = new Map<Bolge, number>()
    katkilar(a, bounds, secim, yogunluk).forEach((k) => m.set(k.b, (m.get(k.b) ?? 0) + k.v))
    const bolgeler = BOLGELER.filter((b) => (m.get(b.id) ?? 0) >= 0.02).map((b) => ({ ad: b.ad, tur: b.tur, payi: m.get(b.id)! })).sort((x, y) => y.payi - x.payi)
    return { a, nabizli: zoneSecs(a, bounds) != null, bolgeler }
  })
}

// Son 6 haftada kalbi süreden tahmin edilen (nabzı olmayan) aktivite sayısı.
export function nabizsizSayisi(acts: Activity[], bugun: string): number {
  const bas = addDays(bugun, -42)
  return acts.filter((a) => activityDate(a) >= bas && !a.avg_hr && !a.hr_zones?.length && Object.keys(kasAgirligi(a.sport_type)).length).length
}

// Bölgesi bilinmeyen son ağırlık seansları (en yeniden eskiye).
export function bolgesizSeanslar(acts: Activity[], secim: SeansSecimi, bugun: string): Activity[] {
  const once = addDays(bugun, -60)
  return acts.filter((a) => kuvvetMi(a) && activityDate(a) >= once && !a.gym && !seansi(a, secim))
}

// Kalp başka sporlarla da gelişir, Aşil ve kaval kemiği yalnızca koşuyla: arayı açan koşucu nefesine güvenip fazla koşabilir.
// Kalp değişim aşamasına gelmişken gelmeyenlerin adı; yoksa null.
export function kosuyaAlismayan(durum: BolgeDurumu[]): string | null {
  const gelisti = (id: Bolge) => ['ilik', 'sicak'].includes(durum.find((d) => d.id === id)!.asama)
  if (!gelisti('kalp')) return null
  const geri = [!gelisti('asil') && 'Aşil tendonun', !gelisti('kaval') && 'kaval kemiğin'].filter(Boolean)
  return geri.length ? geri.join(' ve ') : null
}

// Bu haftanın kuvvet günleri: toplam ve bacağı içerenler. "Antrenman" türü yalnızca bölgesi belliyse sayılır.
export function kuvvetGunleri(acts: Activity[], secim: SeansSecimi, pazartesi: string): { gun: number; bacak: number } {
  const gun = new Set<string>()
  const bacak = new Set<string>()
  for (const a of acts) {
    if (!(kuvvetMi(a) || a.gym) || activityDate(a) < pazartesi) continue
    if (a.gym) {
      gun.add(activityDate(a))
      if (['onbacak', 'kalca', 'arkabacak'].some((b) => a.gym![b]?.w === 1)) bacak.add(activityDate(a))
      continue
    }
    const s = seansi(a, secim)
    if (s === 'yok' || (!s && !STRENGTH_TYPES.includes(a.sport_type))) continue
    gun.add(activityDate(a))
    if (s === 'bacak' || s === 'tum') bacak.add(activityDate(a))
  }
  return { gun: gun.size, bacak: bacak.size }
}

// Koşusuz gün bacak kuvvetine uygun mu: bu hafta 2 bacak günü dolmamış, bugün koşulmamış, dün ya da bugün bacak ve sert gün yok.
export function kuvvetGunuMu(acts: Activity[], bugun: string): boolean {
  if (acts.some((a) => activityDate(a) === bugun && ALL_RUN_TYPES.includes(a.sport_type))) return false
  if (bacakGunu(acts) || sertGun(acts)) return false
  return kuvvetGunleri(acts, secimOku(), weekStart(bugun)).bacak < 2
}
