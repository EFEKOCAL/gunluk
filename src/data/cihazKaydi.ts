// Hesaba bağlı olmayan anahtarlarda duran kişisel kayıtlar (Kendine Gel blokları, Kalıcı ilerlemesi, son okunan yer...).
// Bunlar cihazda tek kopya durduğu için çıkıştan sonra misafire görünüyordu. Burada kimliğe göre ayrılır:
// kimlik değişince geçerli değerler eski kimliğin altına konur, yenisininkiler geri getirilir. Hiçbir kayıt silinmez.
const ANAHTARLAR = [
  'ozel.v1', 'kendinegel.v1', 'ogrenme.v2', 'ogrenme.v1', 'okuma.v1', 'kaynak.yer', 'gunluk.calismaYeri',
  'pusula_ipucu', 'pusula_engel', 'pusula_kalkis', 'pusula_yatis', 'sabah_gecildi', 'spor_haftalik_kosu', 'spor_kuvvet_bolge', 'gym_taslak', 'gym_gecilen', 'eksik-kayit-kapali', 'molaOnerisiGizli',
]
const SAHIP = 'gunluk.cihaz.sahip' // geçerli değerlerin kimliği: kullanıcı id'si, 'misafir' ya da 'ornek'
const MISAFIR = 'misafir'
export const ORNEK = 'ornek' // örnek verilerle gezen misafir: kayıtları kimseye geçmez, kimseyle birleşmez (ornek.ts)
const yeri = (kim: string, k: string) => `gunluk.cihaz.${kim}.${k}`

// Bu özellikten önceki kayıtlar kimin: eşitlenmişse o hesabın.
function eskiSahip(): string | null {
  for (const k of ['kendinegel.gunluk.owner', 'gunluk.sync.owner']) {
    try {
      const v = JSON.parse(localStorage.getItem(k) ?? 'null')
      if (typeof v === 'string' && v) return v
    } catch { /* bozuk kayıt */ }
  }
  return null
}

export const sahip = () => localStorage.getItem(SAHIP)

type Kayit = Record<string, unknown>
type Dugum = { last?: number }
type Harita = { nodes?: Record<string, Dugum>; lastItem?: Kayit }

// Oturum düşmüşken (misafir) tutulan bloklar ve cevaplar girişte hesabınkine eklenir; aynı kayıtta hesabınki kalır.
const BIRLESTIR: Record<string, (hesap: Kayit, misafir: Kayit) => Kayit> = {
  'kendinegel.v1': (h, m) => {
    const hepsi = (h.entries ?? []) as { id: string; ts: number }[]
    const var_ = new Set(hepsi.map((e) => e.id))
    const ek = ((m.entries ?? []) as { id: string; ts: number }[]).filter((e) => !var_.has(e.id))
    return { ...h, entries: [...hepsi, ...ek].sort((a, b) => a.ts - b.ts), active: h.active ?? m.active ?? null }
  },
  'ogrenme.v2': (h, m) => {
    const maps = { ...(h.maps as Record<string, Harita>) }
    for (const [k, mm] of Object.entries((m.maps ?? {}) as Record<string, Harita>)) {
      const nodes = { ...maps[k]?.nodes }
      for (const [id, n] of Object.entries(mm.nodes ?? {})) if (!nodes[id] || (n.last ?? 0) > (nodes[id].last ?? 0)) nodes[id] = n
      maps[k] = { ...maps[k], nodes, lastItem: { ...mm.lastItem, ...maps[k]?.lastItem } }
    }
    return { ...h, maps, log: [...((h.log ?? []) as { t: number }[]), ...((m.log ?? []) as { t: number }[])].sort((a, b) => a.t - b.t) }
  },
}

export function kimligeGec(uid: string | null) {
  try {
    const yeni = uid ?? MISAFIR
    const eski = localStorage.getItem(SAHIP) ?? eskiSahip() ?? yeni
    const donecek = ANAHTARLAR.filter((k) => localStorage.getItem(yeri(yeni, k)) !== null)
    // Misafirken biriken kayıtlar, bu cihazda ilk kez giriş yapan hesaba olduğu gibi geçer.
    const hesaba = eski === MISAFIR && yeni !== ORNEK
    if (eski !== yeni && !(hesaba && !donecek.length)) {
      for (const k of ANAHTARLAR) {
        const v = localStorage.getItem(k)
        if (v === null) continue
        const hesapta = hesaba && BIRLESTIR[k] ? localStorage.getItem(yeri(yeni, k)) : null
        if (hesapta !== null) localStorage.setItem(yeri(yeni, k), JSON.stringify(BIRLESTIR[k](JSON.parse(hesapta), JSON.parse(v))))
        else localStorage.setItem(yeri(eski, k), v) // önce kopya, sonra silme: yer yetmezse kayıt yerinde kalır
        localStorage.removeItem(k)
      }
    }
    // Kimlik aynıyken de çalışır: yarıda kesilmiş bir geçiş tamamlanır.
    for (const k of donecek) {
      if (localStorage.getItem(k) !== null) continue
      localStorage.setItem(k, localStorage.getItem(yeri(yeni, k))!)
      localStorage.removeItem(yeri(yeni, k))
    }
    localStorage.setItem(SAHIP, yeni)
  } catch { /* depolama kapalı, dolu ya da kayıt bozuk: değerler yerinde kalır */ }
}
