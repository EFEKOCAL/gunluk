// Örnek veriler: misafir boş ekran görmesin. İlk açılışta karşılama ekranından (pages/Karsilama) seçilir.
// Hesaba ve gerçek misafir kaydına karışmaması iki yerden sağlanır:
// - tablolar ayrı depoda durur (local.ts ORNEK_STORE); yedek ve hesaba aktarma o depoya bakmaz,
// - Odak blokları gibi hesapsız anahtarlar 'ornek' kimliğiyle ayrılır (cihazKaydi.ts); odak-db.js bu kimlikteyken göndermez.
import { todayStr } from '../date'
import { ORNEK, kimligeGec, sahip } from './cihazKaydi'
import { ORNEK_STORE, hasLocalData, writeLocal } from './local'
import { ornekVeri } from './ornekVeri'

const SECIM = 'gunluk.ornek' // '1' örnek veriler, '0' kendi kaydı; yoksa karşılama ekranı
const TARIH = 'gunluk-ornek.tarih' // örneklerin kurulduğu gün
const ODAK = 'kendinegel.v1'

// Örnekler bugüne göre üretilir ve her gün baştan kurulur (son günler boş kalmasın). Süren blok varsa beklenir.
function ornekKur() {
  const today = todayStr()
  if (localStorage.getItem(TARIH) === today && localStorage.getItem(ODAK)) return
  const aktif = JSON.parse(localStorage.getItem(ODAK) ?? 'null')?.active
  if (aktif && Date.now() - aktif.start < 6 * 3600_000) return
  const { tablolar, odak } = ornekVeri(new Date())
  for (const [t, rows] of Object.entries(tablolar)) writeLocal(t, rows, ORNEK_STORE)
  localStorage.setItem(ODAK, JSON.stringify(odak))
  localStorage.setItem(TARIH, today)
}

// Önceden misafir kaydı girmiş kişiye karşılama sorulmaz.
const kaydiVar = () => hasLocalData() || Boolean(JSON.parse(localStorage.getItem(ODAK) ?? 'null')?.entries?.length)

export type Mod = 'hesap' | 'misafir' | 'ornek' | 'karsilama'

// Geçerli kimliği kurar (App: açılış ve oturum değişimi). uid null = giriş yok.
export function kimlikKur(uid: string | null): Mod {
  try {
    if (uid) {
      localStorage.removeItem(SECIM) // çıkıştan sonra karşılama ekranı gelsin
      if (sahip() === ORNEK) kimligeGec(null) // önce örnekler kalkar, sonra gerçek misafir blokları hesaba geçer
      kimligeGec(uid)
      return 'hesap'
    }
    const secim = localStorage.getItem(SECIM)
    if (secim !== '1') {
      kimligeGec(null)
      return secim === '0' || kaydiVar() ? 'misafir' : 'karsilama'
    }
    kimligeGec(ORNEK)
    if (sahip() !== ORNEK) return 'misafir' // kimlik geçişi yarım kaldıysa gerçek kayıtların üstüne yazılmaz
    try { ornekKur() } catch { /* yer yetmediyse kurulabildiği kadarıyla */ }
    return 'ornek'
  } catch {
    kimligeGec(uid) // depolama kapalı ya da kayıt bozuk
    return uid ? 'hesap' : 'misafir'
  }
}

// Kullanıcı seçimi: örnekler ile kendi kaydı arasında geçer. Öteki tarafın kayıtları silinmez.
export function ornegeGec(ac: boolean) {
  localStorage.setItem(SECIM, ac ? '1' : '0')
  window.location.hash = '#/'
  window.location.reload() // kimlik, önbellek ve iframe'ler baştan kurulsun
}
