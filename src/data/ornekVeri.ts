// Örnek veri üretici: uydurma bir kişinin son dört ayı, bugüne göre hesaplanır (saf; depoya ornek.ts yazar).
// Aynı gün hep aynı veri çıkar. Sayılar birbiriyle tutarlıdır: yenen ile kilo gidişi aynı harcamayı verir.
import { addDays, isoWeekday, parseDate, toDateStr } from '../date'
import { PROGRAM, tanimi } from '../gym'

type Row = Record<string, unknown>
const U = 'ornek'
const GUN = 119 // en eski kayıt kaç gün önce

// Sabit tohumlu rastgele sayı (mulberry32).
function zar(tohum: number) {
  let a = tohum
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ad, birim, 100 g başına: kcal, protein, karbonhidrat, yağ, lif; porsiyon adı ve gramı
type Besin = [string, 'g' | 'ml', number, number, number, number, number, string?, number?]
const BESIN: Record<string, Besin> = {
  yulaf: ['Yulaf ezmesi', 'g', 372, 13, 60, 7, 10],
  sut: ['Süt (yarım yağlı)', 'ml', 47, 3.3, 4.7, 1.6, 0],
  muz: ['Muz', 'g', 89, 1.1, 23, 0.3, 2.6, 'adet', 120],
  badem: ['Badem', 'g', 590, 21, 20, 50, 12],
  yumurta: ['Yumurta', 'g', 143, 12.6, 0.7, 9.5, 0, 'adet', 55],
  peynir: ['Beyaz peynir', 'g', 260, 16, 2.5, 21, 0, 'dilim', 30],
  ekmek: ['Tam buğday ekmeği', 'g', 247, 11, 43, 3.4, 6.5, 'dilim', 30],
  tavuk: ['Izgara tavuk göğsü', 'g', 165, 31, 0, 3.6, 0],
  somon: ['Fırında somon', 'g', 206, 22, 0, 12, 0],
  makarna: ['Haşlanmış makarna', 'g', 158, 5.8, 31, 0.9, 1.8],
  pilav: ['Pirinç pilavı', 'g', 150, 2.8, 28, 3, 0.5],
  elma: ['Elma', 'g', 52, 0.3, 14, 0.2, 2.4, 'adet', 180],
  // Kendi besinleri (Besinlerim sayfası)
  kofte: ['Ev köftesi', 'g', 230, 20, 6, 14, 0.6, 'adet', 35],
  corba: ['Ev yapımı mercimek çorbası', 'g', 60, 3.2, 8.5, 1.5, 1.8, 'kase', 250],
  fasulye: ['Kuru fasulye (evde)', 'g', 118, 6.5, 16, 3.2, 5, 'tabak', 300],
  bulgur: ['Bulgur pilavı (evde)', 'g', 120, 3.5, 21, 2.5, 4, 'tabak', 200],
  salata: ['Mevsim salata (evde)', 'g', 45, 1.2, 4.5, 2.6, 1.8, 'kase', 200],
  yogurt: ['Ev yoğurdu', 'g', 61, 3.5, 4.7, 3.3, 0, 'kase', 200],
}
const KENDI = ['kofte', 'corba', 'fasulye', 'bulgur', 'salata', 'yogurt']
type Tabak = [string, number][]
const KAHVALTI: Tabak[] = [[['yulaf', 70], ['sut', 250], ['muz', 120], ['badem', 15]], [['yumurta', 110], ['peynir', 60], ['ekmek', 90]]]
const OGLE: Tabak[] = [[['tavuk', 180], ['bulgur', 220], ['salata', 200], ['yogurt', 200]], [['fasulye', 300], ['pilav', 180], ['yogurt', 150]], [['kofte', 140], ['makarna', 200], ['salata', 200]]]
const AKSAM: Tabak[] = [[['corba', 250], ['tavuk', 160], ['ekmek', 60], ['salata', 200]], [['somon', 160], ['bulgur', 180], ['salata', 150]]]
const ARA: Tabak[] = [[['elma', 180], ['badem', 25]], [['yogurt', 200], ['muz', 120]]]

const DERSLER: Record<string, string[]> = {
  Matematik: ['Türev alma kuralları', 'İntegral: 10 soru', 'Limit tekrarı', 'Çıkmış sorular'],
  Fizik: ['Newton yasaları özeti', 'İş ve enerji soruları', 'Basit harmonik hareket'],
  Kimya: ['Mol hesapları', 'Asit ve baz tepkimeleri', 'Laboratuvar raporu'],
  İngilizce: ['30 kelime kartı', 'Okuma parçası ve sorular', 'Kısa yazı denemesi'],
}

const r1 = (n: number) => Math.round(n * 10) / 10

export function ornekVeri(simdi: Date): { tablolar: Record<string, Row[]>; odak: Row } {
  const r = zar(2026)
  const today = toDateStr(simdi)
  const saat = simdi.getHours()
  const D = (n: number) => addDays(today, -n) // n gün önce
  const an = (d: string, h: number, m = 0) => { const t = parseDate(d); t.setHours(h, m, 0, 0); return t }
  const sec = <T,>(xs: T[]): T => xs[Math.floor(r() * xs.length)]
  const dal = (n: number) => (r() * 2 - 1) * n // ±n
  let no = 0
  const satir = (d: string, x: Row): Row => ({ id: `ornek-${++no}`, user_id: U, created_at: an(d, 9).toISOString(), ...x })

  // Kilo ve ölçüler: haftada ~0,3 kg iner
  const weights: Row[] = []
  for (let i = GUN; i >= 0; i--) if (i === 0 || r() < 0.85) weights.push(satir(D(i), { date: D(i), kg: r1(78.6 + i * 0.045 + dal(0.45)), note: null }))
  const measurements: Row[] = []
  for (let i = 5; i <= GUN; i += 14) {
    const p = i / GUN // 1 = en eski
    measurements.push(satir(D(i), { date: D(i), waist_cm: r1(86.5 + p * 5.5 + dal(0.3)), neck_cm: r1(38 + p * 0.6), hip_cm: r1(98 + p * 3), chest_cm: r1(101 + p * 1.5), arm_cm: r1(35 - p), thigh_cm: r1(57 + p), note: null }))
  }

  // Yemek ve su
  const foodId = (k: string) => (KENDI.includes(k) ? `ornek-besin-${k}` : null)
  const deger = (k: string, g: number) => {
    const [, , kcal, p, c, f, l] = BESIN[k]
    return { kcal: r1((kcal * g) / 100), protein: r1((p * g) / 100), carb: r1((c * g) / 100), fat: r1((f * g) / 100), fiber: r1((l * g) / 100) }
  }
  const kalem = (k: string, g: number): Row => {
    const [name, unit, , , , , , porsiyon, pg] = BESIN[k]
    const adetli = porsiyon && pg && g % pg === 0
    return { food_id: foodId(k), name, amount: adetli ? g / pg : g, unit_label: adetli ? porsiyon : unit, grams: g, ...deger(k, g), approx: false }
  }
  const foods = KENDI.map((k) => {
    const [name, unit, kcal, protein, carb, fat, fiber, ad, g] = BESIN[k]
    return satir(D(GUN), { id: foodId(k), name, unit, kcal, protein, carb, fat, fiber, portions: ad ? [{ ad, g }] : [], approx: false, source: null })
  })
  const meal_entries: Row[] = []
  const water_logs: Row[] = []
  for (let i = 60; i >= 0; i--) {
    const d = D(i)
    if (i > 0 && (i === 23 || i === 41)) continue // herkes bazen kaydetmez
    const ogunler: [number, number, Tabak][] = [[1, 8, sec(KAHVALTI)], [2, 13, sec(OGLE)], [3, 16, sec(ARA)], [4, 19, sec(AKSAM)]]
    for (const [meal, h, tabak] of ogunler) {
      if (i === 0 && meal > 1 && saat < h) continue // bugünün gelecek öğünleri boş
      for (const [k, g] of tabak) {
        const pay = BESIN[k][7] ? g : Math.max(5, Math.round((g * (1 + dal(0.12))) / 5) * 5)
        meal_entries.push(satir(d, { date: d, meal, created_at: an(d, h).toISOString(), ...kalem(k, pay) }))
      }
    }
    const bardak = 7 + Math.floor(r() * 4)
    for (let b = 0; b < bardak; b++) {
      const h = 8 + Math.floor((b * 14) / bardak)
      if (i > 0 || h <= Math.max(8, saat)) water_logs.push(satir(d, { date: d, ml: sec([250, 300, 300]), created_at: an(d, h, 20).toISOString() }))
    }
  }
  const sablonlar: [string, Tabak][] = [['Her günkü kahvaltı', KAHVALTI[0]], ['Antrenman sonrası', OGLE[0]]]
  const meal_templates = sablonlar.map(([name], i) => satir(D(50), { id: `ornek-sablon-${i}`, name }))
  const meal_template_items = sablonlar.flatMap(([, tabak], i) => tabak.map(([k, g], position) => ({ id: `ornek-kalem-${i}-${position}`, template_id: `ornek-sablon-${i}`, position, ...kalem(k, g) })))

  // Uyku ve sabah soruları
  const saatYaz = (dk: number) => { const m = ((Math.round(dk / 5) * 5) % 1440 + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
  const sleep_logs: Row[] = []
  for (let i = 45; i >= 0; i--) {
    if (i > 0 && r() < 0.08) continue
    const haftaSonu = isoWeekday(D(i)) >= 6
    const kisa = r() < 0.12
    sleep_logs.push(satir(D(i), { date: D(i), bed_time: saatYaz(23 * 60 + 15 + (haftaSonu ? 40 : 0) + (kisa ? 80 : 0) + dal(25)), wake_time: saatYaz(7 * 60 + (haftaSonu ? 50 : 0) + dal(15)), quality: kisa ? 2 : sec([3, 4, 4, 5]) }))
  }
  const z = zar(7)
  const biri = (xs: number[]) => xs[Math.floor(z() * xs.length)]
  const day_checkins = Array.from({ length: 28 }, (_, i) => i).filter((i) => i !== 11 && i !== 19).map((i) => satir(D(i), {
    date: D(i), sharp: false, sleep_quality: biri([3, 4, 4, 5]), soreness: biri([1, 2, 2, 3]), energy: biri([3, 3, 4, 4]), stress: biri(i < 7 ? [3, 3, 4] : [2, 2, 3]), mood: biri([3, 4, 4, 5]),
  }))

  // Spor: haftada 3 koşu, 3 gym; bugün boş bırakılır ki öneri görünsün
  const activities: Row[] = []
  const gym_workouts: Row[] = []
  const NABIZ = [[0, 118], [118, 147], [147, 162], [162, 177], [177, -1]]
  let aktiviteNo = 0
  const aktivite = (d: string, h: number, x: { name: string; sport_type: string; km: number; dk: number; hr: number; kcal: number; tirmanis: number; pay: number[] }) => {
    const sn = Math.round(x.dk * 60)
    const t = an(d, h, Math.floor(r() * 50))
    const yerel = `${d}T${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}:00`
    activities.push({
      id: 900000000 + ++aktiviteNo, user_id: U, name: x.name, sport_type: x.sport_type, start_date: t.toISOString(), start_date_local: yerel,
      distance_m: Math.round(x.km * 1000), moving_time_s: sn, avg_speed: x.km ? r1(((x.km * 1000) / sn) * 100) / 100 : null, avg_hr: Math.round(x.hr + dal(4)),
      calories: Math.round(x.kcal), elevation_gain_m: x.tirmanis, hr_zones: NABIZ.map(([min, max], i) => ({ min, max, time: Math.round(sn * x.pay[i]) })),
    })
    return t
  }
  const kilo: Record<string, number> = { Squat: 45, 'Bench press': 35, 'Overhead press': 22.5, Deadlift: 55, 'Bentover row': 32.5, Barfiks: 0, Dips: 0 }
  let seans = 0
  for (let i = 111; i >= 1; i--) {
    const d = D(i)
    const g = isoWeekday(d)
    if (r() < 0.07) continue
    const ilerleme = (111 - i) / 110 // 0 = en eski, 1 = dün
    const hafif = Math.floor(i / 7) % 4 === 3 ? 0.8 : 1 // dört haftada bir hafif hafta
    if (g === 2 || g === 4 || g === 7) {
      const tempo = 6.35 - ilerleme * 0.55 // dk/km
      const tur = g === 7 ? 'uzun' : g === 4 ? 'tempo' : 'kolay'
      const km = r1((tur === 'uzun' ? 5.5 + ilerleme * 4.5 : tur === 'tempo' ? 4 + ilerleme * 2 : 3.5 + ilerleme * 2) * hafif + dal(0.2))
      aktivite(d, tur === 'uzun' ? 9 : 18, {
        name: { uzun: 'Uzun koşu', tempo: 'Tempo koşusu', kolay: 'Kolay koşu' }[tur], sport_type: 'Run', km, dk: km * (tempo + (tur === 'tempo' ? -0.45 : 0.1) + dal(0.1)),
        hr: { uzun: 146, tempo: 160, kolay: 141 }[tur], kcal: km * 76, tirmanis: Math.round(km * 7 + r() * 15),
        pay: { uzun: [0.08, 0.64, 0.23, 0.05, 0], tempo: [0.08, 0.3, 0.32, 0.26, 0.04], kolay: [0.16, 0.7, 0.12, 0.02, 0] }[tur],
      })
    } else if (g !== 6) {
      const t = aktivite(d, 18, { name: 'Ağırlık', sport_type: 'WeightTraining', km: 0, dk: 58 + dal(8), hr: 112, kcal: 330 + dal(40), tirmanis: 0, pay: [0.6, 0.32, 0.07, 0.01, 0] })
      if (i > 60) continue // defter son iki ayda tutulmuş
      const gun = PROGRAM.gunler[seans % PROGRAM.gunler.length]
      gym_workouts.push(satir(d, {
        date: d, started_at: t.toISOString(),
        exercises: gun.map((x) => {
          const zor = r() < 0.35 // zor geçen seansta kilo artmaz
          const kg = kilo[x.ad]
          if (!zor) kilo[x.ad] += x.artis === 5 ? 5 : x.ad === 'Squat' ? 2.5 : seans % 2 ? 2.5 : 0
          return { ...tanimi(x.ad), setler: Array.from({ length: x.set }, (_, s) => ({ kg: kg || null, tekrar: zor && s >= x.set - 1 && x.set > 1 ? x.tekrar - 1 : x.tekrar, rpe: s === x.set - 1 ? (zor ? 9.5 : 8) : 7.5 })) }
        }),
      }))
      seans++
    } else if (Math.floor(i / 7) % 3 === 0) {
      const km = r1(18 + ilerleme * 8 + dal(3))
      aktivite(d, 11, { name: 'Sahil turu', sport_type: 'Ride', km, dk: (km / 21) * 60, hr: 128, kcal: km * 24, tirmanis: Math.round(km * 4), pay: [0.3, 0.6, 0.09, 0.01, 0] })
    }
  }

  // Okuma
  const kitap = (id: string, title: string, author: string, total_pages: number, x: Row): Row =>
    satir((x.started_on as string) ?? D(20), { id: `ornek-kitap-${id}`, title, author, total_pages, start_page: 0, status: 'bitti', started_on: null, finished_on: null, rating: null, liked: false, review: null, cover_url: null, isbn: null, ...x })
  const books = [
    kitap('suc', 'Suç ve Ceza', 'Fyodor Dostoyevski', 687, { status: 'okunuyor', started_on: D(27) }),
    kitap('memed', 'İnce Memed 1', 'Yaşar Kemal', 436, { started_on: D(60), finished_on: D(29), rating: 5, liked: true, review: 'Uzun zamandır bir kitabı bu kadar hızlı bitirmemiştim.' }),
    kitap('madonna', 'Kürk Mantolu Madonna', 'Sabahattin Ali', 160, { started_on: D(82), finished_on: D(70), rating: 4.5, liked: true }),
    kitap('ciftlik', 'Hayvan Çiftliği', 'George Orwell', 152, { started_on: D(98), finished_on: D(90), rating: 4 }),
    kitap('saat', 'Saatleri Ayarlama Enstitüsü', 'Ahmet Hamdi Tanpınar', 382, { started_on: D(140), finished_on: D(104), rating: 4.5 }),
    kitap('simyaci', 'Simyacı', 'Paulo Coelho', 188, { started_on: D(160), finished_on: D(150), rating: 3 }),
    kitap('tutunamayanlar', 'Tutunamayanlar', 'Oğuz Atay', 724, { status: 'okunacak' }),
    kitap('sapiens', 'Sapiens', 'Yuval Noah Harari', 412, { status: 'okunacak' }),
    kitap('ulysses', 'Ulysses', 'James Joyce', 850, { status: 'birakildi', started_on: D(120) }),
  ]
  const reading_logs: Row[] = []
  const oku = (id: string, from: number, to: number, son: number | null) => {
    let sayfa = 0
    const gunluk = son ? son / (from - to + 1) : 13
    for (let i = from; i >= to; i--) {
      if (i !== to && r() < 0.13) continue
      sayfa = i === to && son ? son : Math.min(son ? son - 1 : 680, Math.round(sayfa + gunluk * 1.1 + dal(4)))
      reading_logs.push(satir(D(i), { book_id: `ornek-kitap-${id}`, date: D(i), page_to: sayfa, minutes: 20 + Math.round(r() * 20), note: null }))
    }
  }
  oku('madonna', 82, 70, 160)
  oku('memed', 60, 29, 436)
  oku('suc', 27, 1, null)
  const book_notes = [
    satir(D(14), { book_id: 'ornek-kitap-suc', kind: 'not', page: 96, text: 'Raskolnikov\'un kendini haklı çıkarma çabası, işlediği suçtan daha çok yoruyor onu.' }),
    satir(D(35), { book_id: 'ornek-kitap-memed', kind: 'not', page: 310, text: 'Çukurova betimlemeleri için tekrar dönülecek bölüm.' }),
  ]

  // Hedefler ve hatırlatmalar
  const hedef = (id: string, position: number, title: string, x: Row): Row =>
    satir(D(42), { id: `ornek-hedef-${id}`, position, title, kind: 'amount', unit: null, source: 'manual', cue: null, weekdays: [1, 2, 3, 4, 5, 6, 7], levels: [], step: null, max_target: null, start_date: D(42), suggest_after: null, archived_at: null, ...x })
  const habits = [
    hedef('okuma', 0, 'Kitap okuma', { source: 'reading', cue: 'Yatmadan önce', step: 2, max_target: 30, levels: [{ from: D(42), target: 8 }, { from: D(18), target: 12 }] }),
    hedef('esneme', 1, 'Esneme', { kind: 'check', cue: 'Kahvaltıdan sonra' }),
    hedef('yuruyus', 2, 'Yürüyüş', { unit: 'dk', cue: 'Öğle arasında', levels: [{ from: D(42), target: 20 }] }),
  ]
  const habit_logs: Row[] = []
  for (let i = 42; i >= 0; i--) {
    if (r() < 0.8) habit_logs.push(satir(D(i), { habit_id: 'ornek-hedef-esneme', date: D(i), value: 1 }))
    if (i > 0 && r() < 0.75) habit_logs.push(satir(D(i), { habit_id: 'ornek-hedef-yuruyus', date: D(i), value: sec([15, 20, 20, 25, 30]) }))
  }
  const reminders = [
    satir(D(2), { date: D(1), text: 'Faturayı öde', done_at: an(D(1), 12).toISOString() }),
    satir(D(2), { date: today, text: 'Annemi ara', done_at: null }),
    satir(D(2), { date: D(-1), text: 'Kütüphane kitabını iade et', done_at: null }),
    satir(D(2), { date: D(-4), text: 'Diş hekimi, 14.30', done_at: null }),
  ]

  const etkinlik = (gun: number, title: string, kind: string, bas: string | null, bit: string | null, x: Row = {}) =>
    satir(D(7), { date: D(-gun), title, kind, start_time: bas, end_time: bit, place: null, note: null, off: false, ...x })
  const calendar_events = [
    etkinlik(1, 'Proje toplantısı', 'kisisel', '14:00', '15:00'), etkinlik(3, 'Halı saha', 'kisisel', '20:00', '21:00'),
    etkinlik(6, 'Fizik', 'sinav', '10:30', '11:50', { place: 'B-204' }), etkinlik(6, 'Lineer Cebir', 'sinav', '15:00', '16:20', { off: true }),
    etkinlik(9, 'Olasılık', 'sinav', '13:00', '14:20'), etkinlik(20, 'Lineer Cebir', 'butunleme', '15:00', '16:20'),
  ]

  // Odak blokları (public/kendine-gel'in kayıt biçimi)
  const entries: Row[] = []
  const adlar = Object.keys(DERSLER)
  const blok = (t: Date, dk: number, ders: string) => {
    const pay = sec([1, 1, 0.75, 0.75, 0.75, 0.5])
    const task = sec(DERSLER[ders])
    const dagilma = pay === 1 ? 0 : pay === 0.75 ? 1 : 2
    entries.push({
      id: `ornek-${t.getTime().toString(36)}`, ts: t.getTime(), endTs: t.getTime() + dk * 60_000, level: 0, env: null, intv: null, task, plan: '', trigger: null, course: ders, courseOther: '',
      plannedMin: dk, sw: false, actualMin: dk, completed: true, feedback: null, focusShare: pay, pauses: [],
      distr: Array.from({ length: dagilma }, (_, n) => ({ t: t.getTime() + (n + 1) * 8 * 60_000, k: sec(['telefon', 'telefon', 'dusunce', 'cevre']) })),
    })
  }
  for (let i = 75; i >= 1; i--) {
    if (r() < (isoWeekday(D(i)) >= 6 ? 0.45 : 0.12)) continue
    const saatler = [10, 14, 16, 20].slice(0, 2 + Math.floor(r() * 3))
    for (const h of saatler) blok(an(D(i), h, Math.floor(r() * 25)), sec([25, 25, 45, 45, 60]), adlar[(i + h) % adlar.length])
  }
  const sabah = new Date(simdi.getTime() - 100 * 60_000)
  if (toDateStr(sabah) === today && sabah.getHours() >= 6) blok(sabah, 45, adlar[0])
  entries.sort((a, b) => Number(a.ts) - Number(b.ts))

  return {
    tablolar: {
      profiles: [{ user_id: U, height_cm: 178, birth_date: '1997-05-14', sex: 'erkek', goal_kg: 75, measure_weekday: isoWeekday(D(5)), activity_level: null, pace_pct: null, kcal_target: null, protein_target: null, break_until: null, updated_at: an(D(GUN), 9).toISOString() }],
      weights, measurements, day_flags: [], foods, meal_entries, meal_templates, meal_template_items, water_logs, sleep_logs, day_checkins,
      activities, gym_workouts, books, reading_logs, book_notes, habits, habit_logs, reminders, calendar_events, course_plans: [],
    },
    odak: { v: 2, entries, active: null, break: null, prefs: { courses: adlar, goalMin: 120, minutes: 25, introSeen: true, notifAsked: false, wakeLock: true, plans: [] } },
  }
}
