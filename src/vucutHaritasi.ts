// Vücut haritası: hangi bölge ne kadar düzenli çalışmış (saf; React yok).
// Ölçüm değil tahmindir. Her bölge kendi haftalık hedefiyle karşılaştırılır (1 = hedef kadar düzenli), bölgeler birbiriyle değil.
// Bölge ağırlıkları, hedefler, süreler ve eşikler uygulamanın varsayımıdır; değişirse pages/nasil/icerik.ts de değişmeli.
import { addDays, daysBetween } from './date'
import { ALL_RUN_TYPES, STRENGTH_TYPES, zoneBounds, zoneSecs } from './sport'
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

const KOSU: Agirlik = { baldir: 1, onbacak: 0.8, arkabacak: 0.5, kalca: 0.7, karin: 0.2, bel: 0.2 }
const SAHA: Agirlik = { ...KOSU, arkabacak: 0.7, kalca: 0.8, karin: 0.3 }
const YURUYUS: Agirlik = { baldir: 0.6, kalca: 0.5, onbacak: 0.4, arkabacak: 0.4 }
const BISIKLET: Agirlik = { onbacak: 1, kalca: 0.6, baldir: 0.6, arkabacak: 0.35 }
// Dağ bisikleti: gidonu ve gövdeyi tutmak kol, omuz ve beli de çalıştırır.
const DAG_BISIKLETI: Agirlik = { ...BISIKLET, kol: 0.3, bel: 0.3, karin: 0.3, omuz: 0.2, sirt: 0.2 }
const YUZME: Agirlik = { sirt: 1, omuz: 0.9, kol: 0.7, gogus: 0.5, karin: 0.5, onbacak: 0.3, kalca: 0.3 }
const KUREK: Agirlik = { sirt: 0.8, onbacak: 0.8, kalca: 0.7, arkabacak: 0.6, kol: 0.5, bel: 0.5, karin: 0.4 }
const KAYAK: Agirlik = { onbacak: 1, kalca: 0.7, arkabacak: 0.5, baldir: 0.2, karin: 0.3 }
const KUZEY_KAYAGI: Agirlik = { sirt: 0.8, kol: 0.7, kalca: 0.7, onbacak: 0.6, omuz: 0.5, karin: 0.5, baldir: 0.5 }
const TUR_KAYAGI: Agirlik = { kalca: 0.9, onbacak: 0.9, baldir: 0.5, arkabacak: 0.5, karin: 0.3 }
const PATEN: Agirlik = { kalca: 1, onbacak: 0.9, arkabacak: 0.4, baldir: 0.4, bel: 0.3 }
const MERDIVEN: Agirlik = { kalca: 0.9, onbacak: 0.9, baldir: 0.7, arkabacak: 0.5 }
const ELIPTIK: Agirlik = { onbacak: 0.7, kalca: 0.6, arkabacak: 0.5, baldir: 0.4, kol: 0.2 }
const KANO: Agirlik = { sirt: 0.9, omuz: 0.7, kol: 0.7, karin: 0.6 }
const TIRMANIS: Agirlik = { kol: 1, sirt: 0.9, omuz: 0.6, karin: 0.6, onbacak: 0.3 }
const SORF: Agirlik = { sirt: 0.6, omuz: 0.6, kol: 0.5, karin: 0.5, onbacak: 0.4 }
const EL_BISIKLETI: Agirlik = { kol: 1, omuz: 0.9, gogus: 0.5, sirt: 0.5 }
const DANS: Agirlik = { baldir: 0.7, onbacak: 0.6, kalca: 0.6, karin: 0.4 }
const KARMA: Agirlik = { onbacak: 0.8, kalca: 0.8, arkabacak: 0.6, baldir: 0.6, karin: 0.5, sirt: 0.5, omuz: 0.5, kol: 0.5, gogus: 0.4 }
const YOGA: Agirlik = { karin: 0.5, bel: 0.4, kalca: 0.3, omuz: 0.2 }
const MASA_TENISI: Agirlik = { baldir: 0.3, onbacak: 0.3, kol: 0.3, omuz: 0.2 }

const YURUYUS_TURLERI = ['Walk', 'Hike', 'Snowshoe', 'Golf']
const SAHA_TURLERI = ['Soccer', 'Basketball', 'Volleyball', 'Tennis', 'Padel', 'Pickleball', 'Badminton', 'Squash', 'Racquetball', 'Cricket']

// Strava'nın resmî tür listesindeki (developers.strava.com, SportType, Aralık 2026) bütün hareketli türler.
// Ağırlık türleri burada yok: onların bölgesi seansın adından ya da kullanıcının seçiminden gelir.
const TUR_AGIRLIK: Record<string, Agirlik> = {
  ...Object.fromEntries(ALL_RUN_TYPES.map((t) => [t, KOSU])),
  ...Object.fromEntries(YURUYUS_TURLERI.map((t) => [t, YURUYUS])),
  ...Object.fromEntries(SAHA_TURLERI.map((t) => [t, SAHA])),
  ...Object.fromEntries([...SPEED_TYPES, 'Velomobile'].map((t) => [t, BISIKLET])),
  MountainBikeRide: DAG_BISIKLETI, EMountainBikeRide: DAG_BISIKLETI,
  AlpineSki: KAYAK, Snowboard: KAYAK, NordicSki: KUZEY_KAYAGI, RollerSki: KUZEY_KAYAGI, BackcountrySki: TUR_KAYAGI,
  IceSkate: PATEN, InlineSkate: PATEN, Skateboard: { onbacak: 0.4, baldir: 0.4, kalca: 0.3 },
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

// Yokuş payı: dik rotada (km başına tırmanış) kalça, ön bacak ve baldır daha çok çalışır. En çok 1'e çıkar.
function yokuslu(t: string, a: Activity): Agirlik {
  const w = kasAgirligi(t)
  const km = (a.distance_m ?? 0) / 1000
  const dik = km > 0 ? (a.elevation_gain_m ?? 0) / km : 0
  const adim = YURUYUS_TURLERI.includes(t) || t === 'Run' || t === 'TrailRun'
  const bisiklet = SPEED_TYPES.includes(t) || t === 'EMountainBikeRide'
  if (dik <= 0 || (!adim && !bisiklet)) return w
  const k = Math.min(1, dik / (adim ? 60 : 30))
  const ek: Agirlik = adim ? { kalca: 0.2, onbacak: 0.2, baldir: 0.15 } : { kalca: 0.15 }
  const out = { ...w }
  for (const [b, x] of Object.entries(ek) as [Bolge, number][]) out[b] = Math.min(1, (w[b] ?? 0) + x * k)
  return out
}

// Nabızsız aktivitenin dakika başına yoğunluğu: aynı türden nabızlı en az 5 aktiviten varsa onların ortancası, yoksa varsayılan.
const aile = (t: string) => (t === 'EMountainBikeRide' ? 'EBikeRide' : t === 'TrailRun' || t === 'VirtualRun' ? 'Run' : t)
const esdeger = (z: number[]) => (0.25 * z[0] + z[1] + z[2] + 2 * (z[3] + z[4])) / 60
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
  bacak: { onbacak: 1, kalca: 1, arkabacak: 1, baldir: 0.5, bel: 0.5, diztendon: 1, asil: 0.3 },
  itis: { gogus: 1, omuz: 1, kol: 0.5 },
  cekis: { sirt: 1, kol: 1, bel: 0.3, omuz: 0.3 },
  karin: { karin: 1, bel: 0.5 },
  tum: { onbacak: 0.7, kalca: 0.7, arkabacak: 0.7, baldir: 0.3, bel: 0.5, gogus: 0.7, omuz: 0.7, sirt: 0.7, kol: 0.7, karin: 0.5, diztendon: 0.7, asil: 0.2 },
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
const seansi = (a: Activity, secim: SeansSecimi): Seans | null => secim[a.id] ?? seansTahmini(a.name)

// ---- Bir aktivitenin bölgelere katkısı (1 = bir haftalık hedefin tamamı) ----

const HAFTA_DK = 150 // DSÖ alt sınırı: haftada 150 dk orta yoğunluk
const HAFTA_KM = 20
const HAFTA_SEANS = 2 // DSÖ: haftada en az 2 kuvvet günü

const TAM_SEANS_DK = 30 // daha kısa ağırlık seansı süresi oranında sayılır
const TAVAN = 1.2 // hedefin üstündeki hacim puanı sınırsız şişirmesin; bırakınca harita aylarca sıcak kalmasın

// w: bölge payı (aynı kaynağın o bölgeye verebileceği en çok puan TAVAN × w; karın yalnızca koşuyla ısınamaz).
type Katki = { b: Bolge; kaynak: string; w: number; v: number; yuksek: number }

function katkilar(a: Activity, bounds: ReturnType<typeof zoneBounds>, secim: SeansSecimi, yogunluk: Map<string, number>): Katki[] {
  const out: Katki[] = []
  const t = a.sport_type
  const dk = (a.moving_time_s ?? 0) / 60
  const z = zoneSecs(a, bounds)
  const yuksek = z ? (2 * (z[3] + z[4])) / 60 / HAFTA_DK : 0
  // DSÖ kartının sayımı, 1. bölge çeyrek eklenir. Nabız yoksa süreden ve kendi alışılmış yoğunluğundan.
  const v = (z ? esdeger(z) : dk * (yogunluk.get(aile(t)) ?? (HAFIF_TURLER.includes(t) ? 0.5 : 1))) / HAFTA_DK

  const kas = yokuslu(t, a)
  const kuvvet = kuvvetMi(a)
  if (z || Object.keys(kas).length) {
    const w = kuvvet ? 0.5 : 1 // ağırlıkta nabız, aynı ölçüde dayanıklılık çalışması demek değil
    out.push({ b: 'kalp', kaynak: kuvvet ? 'agirlik' : 'hareket', w, v: v * w, yuksek: yuksek * w })
  }
  for (const [b, w] of Object.entries(kas) as [Bolge, number][]) out.push({ b, kaynak: t, w: Math.max(w, kasAgirligi(t)[b] ?? 0), v: v * w, yuksek: yuksek * w })

  // Tendon ve kemik nabza değil, adım yüküne bakar: mesafe ve tırmanış.
  const km = (a.distance_m ?? 0) / 1000
  const yuruyus = YURUYUS_TURLERI.includes(t)
  const carpan = ALL_RUN_TYPES.includes(t) ? 1 : SAHA_TURLERI.includes(t) ? 0.8 : yuruyus ? 0.3 : 0
  if (carpan && km > 0) {
    const yuk = (km * carpan) / HAFTA_KM
    const egim = t === 'VirtualRun' ? 0 : Math.min(0.5, (a.elevation_gain_m ?? 0) / km / 100)
    // İniş kayıtlı değil; başladığı yerde biten rotada tırmanış kadar iniş vardır. Frenleme diz tendonuna ek yük bindirir.
    const inis = t === 'VirtualRun' ? 0 : Math.min(0.3, (a.elevation_gain_m ?? 0) / km / 150)
    const kaynak = yuruyus ? 'yuruyus' : 'kosu'
    // Yürüyüşte tepe yük koşununkinin yarısı kadar (Aşil) ya da üçte biri (diz): ne kadar yürünürse yürünsün koşuya hazır göstermesin.
    out.push({ b: 'asil', kaynak, w: yuruyus ? 0.4 : 1, v: yuk * (1 + egim), yuksek: 0 })
    out.push({ b: 'kaval', kaynak, w: yuruyus ? 0.3 : 1, v: yuruyus ? yuk / 3 : yuk, yuksek: 0 }) // kemik darbe ister, yürüyüş az verir
    out.push({ b: 'diztendon', kaynak, w: yuruyus ? 0.2 : 0.5, v: yuk * 0.5 * (1 + inis), yuksek: 0 })
  }

  const s = kuvvet ? seansi(a, secim) : null
  if (s) {
    const sure = dk > 0 ? Math.min(1, dk / TAM_SEANS_DK) : 1
    for (const [b, w] of Object.entries(SEANS_AGIRLIK[s]) as [Bolge, number][]) out.push({ b, kaynak: KUVVET, w: 1, v: (w * sure) / HAFTA_SEANS, yuksek: 0 })
  }
  return out.filter((k) => k.v > 0)
}
const KUVVET = 'kuvvet'

// ---- Harita ----

export type Seviye = 'yok' | 'soguk' | 'serin' | 'ilik' | 'sicak'
export const SEVIYE_AD: Record<Seviye, string> = { yok: 'Kayıt yok', soguk: 'Soğuk', serin: 'Serin', ilik: 'Ilık', sicak: 'Sıcak' }
export const SEVIYE_ACIKLAMA: Record<Exclude<Seviye, 'yok'>, string> = {
  soguk: 'neredeyse çalışmamış', serin: 'yeni başlıyor', ilik: 'düzen oturuyor', sicak: 'düzenli çalışıyor',
}

export function seviye(x: number): Exclude<Seviye, 'yok'> {
  return x < 0.2 ? 'soguk' : x < 0.45 ? 'serin' : x < 0.75 ? 'ilik' : 'sicak'
}

export type BolgeDurumu = {
  id: Bolge; ad: string; tur: Tur
  puan: number; seviye: Seviye // birikmiş düzen
  dayaniklilik: number; kuvvet: number // puanın iki kaynağı (birlestir)
  yon: 'artıyor' | 'azalıyor' | 'sabit' // 28 gün öncesine göre
  hafta: number; haftaSeviye: Seviye // son 7 gün
  yuksekPay: number | null // dayanıklılık çalışmasının yüksek nabızdaki payı (birikmiş)
}

const PENCERE = 365
const TAU: Record<Tur, number> = { kalp: 42, kas: 42, tendon: 84, kemik: 84 } // gün; tendon ve kemik yavaş uyum sağlar
const TENDON_SOGUMA = 28 // tendon kazancı bırakınca 1–2 ayda geriliyor (Kubo 2010, 2012): 10 günden uzun arada hızlı soğur

// İki tür iş birbirinin yerini tam tutmaz: büyük olan sayılır, küçüğün üçte biri eklenir.
const birlestir = (d: number, k: number) => Math.min(TAVAN, Math.max(d, k) + 0.3 * Math.min(d, k))

type Kanal = { w: number; gun: Map<number, { v: number; yuksek: number }> } // kaç gün önce → katkı

export function vucutHaritasi(acts: Activity[], secim: SeansSecimi, bugun: string): BolgeDurumu[] {
  const bounds = zoneBounds(acts)
  const yogunluk = kisiselYogunluk(acts)
  const bolgeler = new Map<Bolge, Map<string, Kanal>>()
  for (const a of acts) {
    const once = daysBetween(activityDate(a), bugun)
    if (once < 0 || once > PENCERE) continue
    for (const k of katkilar(a, bounds, secim, yogunluk)) {
      const kanallar = bolgeler.get(k.b) ?? new Map<string, Kanal>()
      bolgeler.set(k.b, kanallar)
      const kanal = kanallar.get(k.kaynak) ?? { w: k.w, gun: new Map() }
      kanallar.set(k.kaynak, kanal)
      kanal.w = Math.max(kanal.w, k.w)
      const e = kanal.gun.get(once)
      kanal.gun.set(once, { v: (e?.v ?? 0) + k.v, yuksek: (e?.yuksek ?? 0) + k.yuksek })
    }
  }
  return BOLGELER.map(({ id, ad, tur }) => {
    const kanallar = bolgeler.get(id)
    const kalan = Math.exp(-1 / TAU[tur])
    const simdi = { d: 0, k: 0 }
    const eski = { d: 0, k: 0 }
    const son7 = { d: 0, k: 0 }
    let ham = 0
    let hamYuksek = 0
    kanallar?.forEach(({ w, gun }, kaynak) => {
      const alan = kaynak === KUVVET ? 'k' : 'd'
      // Üstel ortalama haftalık hıza çevrilir: hedefi aylarca tutturan 1'e yaklaşır.
      let s = 0
      let hafta = 0
      let son = PENCERE
      for (let once = PENCERE; once >= 0; once--) {
        const x = gun.get(once)
        if (x) son = once
        const k = tur === 'tendon' && son - once > 10 ? Math.exp(-1 / TENDON_SOGUMA) : kalan
        s = Math.min(TAVAN * w, s * k + (x?.v ?? 0) * 7 * (1 - kalan))
        if (once === 28) eski[alan] += s
        if (x && once < 7) hafta += x.v
        if (x && alan === 'd') { ham += x.v * kalan ** once; hamYuksek += x.yuksek * kalan ** once }
      }
      simdi[alan] += s
      son7[alan] += Math.min(TAVAN * w, hafta)
    })
    const puan = birlestir(simdi.d, simdi.k)
    const hafta = birlestir(son7.d, son7.k)
    const iz = puan >= 0.02 || hafta > 0 // aylar önceki küçük bir iz kayıt sayılmaz
    const fark = puan - birlestir(eski.d, eski.k)
    return {
      id, ad, tur, puan, hafta, dayaniklilik: simdi.d, kuvvet: simdi.k,
      seviye: iz ? seviye(puan) : 'yok',
      haftaSeviye: iz ? seviye(hafta) : 'yok',
      yon: fark > 0.05 ? 'artıyor' : fark < -0.05 ? 'azalıyor' : 'sabit',
      yuksekPay: ham > 0 && (tur === 'kas' || tur === 'kalp') ? hamYuksek / ham : null,
    }
  })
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
  return acts.filter((a) => kuvvetMi(a) && activityDate(a) >= once && !seansi(a, secim))
}

// Kalp başka sporlarla da ısınır, Aşil ve kaval kemiği yalnızca adımla: arayı açan koşucu nefesine güvenip fazla koşabilir.
// Kalp sıcakken soğuk ya da serin kalanların adı; yoksa null.
export function kosuyaAlismayan(durum: BolgeDurumu[]): string | null {
  const p = (id: Bolge) => durum.find((d) => d.id === id)!.puan
  if (seviye(p('kalp')) !== 'sicak') return null
  const geri = [p('asil') < 0.45 && 'Aşil tendonun', p('kaval') < 0.45 && 'kaval kemiğin'].filter(Boolean)
  return geri.length ? geri.join(' ve ') : null
}

// Bu haftanın kuvvet günleri: toplam ve bacağı içerenler. "Antrenman" türü yalnızca bölgesi belliyse sayılır.
export function kuvvetGunleri(acts: Activity[], secim: SeansSecimi, pazartesi: string): { gun: number; bacak: number } {
  const gun = new Set<string>()
  const bacak = new Set<string>()
  for (const a of acts) {
    if (!kuvvetMi(a) || activityDate(a) < pazartesi) continue
    const s = seansi(a, secim)
    if (s === 'yok' || (!s && !STRENGTH_TYPES.includes(a.sport_type))) continue
    gun.add(activityDate(a))
    if (s === 'bacak' || s === 'tum') bacak.add(activityDate(a))
  }
  return { gun: gun.size, bacak: bacak.size }
}
