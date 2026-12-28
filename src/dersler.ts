// Odak'taki ders adı (kendine-gel store.js OWNER_COURSES) ↔ ders kaynağının kısa adı (public/kalici/content/courses.json).
const DERSLER: Record<string, string> = {
  'İşletim Sistemleri': 'isletim-sistemleri',
  'Sinyaller ve Sistemler': 'sinyaller-ve-sistemler',
  'Mikrodenetleyiciler': 'mikrodenetleyiciler',
  'Yapay Sinir Ağları': 'yapay-sinir-aglari',
  'Nesne Yönelimli Programlama': 'nyp-java',
  'Atatürk İlkeleri ve İnkılap Tarihi': 'ataturk-ilkeleri',
  'Algoritma Analizi': 'algoritma-analizi',
}

export const dersId = (ad: string | null | undefined): string | null => (ad && DERSLER[ad]) || null
export const dersAdi = (id: string | null): string | null => Object.keys(DERSLER).find((k) => DERSLER[k] === id) ?? null
// Dersin kaynağını açan adres; kaynağı olmayan derste Dersler kaldığı yerden açılır.
export const dersYolu = (ad: string | null | undefined) => (dersId(ad) ? `/dersler?ders=${encodeURIComponent(ad!)}` : '/dersler')
