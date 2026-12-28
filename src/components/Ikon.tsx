// Çizgi ikonlar (24'lük ızgara, tek kalınlık, renk = metin rengi). Yanında her zaman metin ya da aria-label bulunur.
const YOL = {
  gun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  vucut: 'M12 3.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM5 10.5l4.5.8V15L8 20.5M19 10.5l-4.5.8V15l1.5 5.5M9.5 11.3h5M9.5 15h5',
  yemek: 'M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-7M17 14c-2 0-3-2-3-5.5S15.500 3 17 3v11Z',
  spor: 'M3 12h3l3-7 5 14 3-7h4',
  calisma: 'M12 6.500C10.300 5.200 8 4.500 4 4.500v13c4 0 6.300.7 8 2 1.700-1.300 4-2 8-2v-13c-4 0-6.300.7-8 2ZM12 6.500v13',
  sayac: 'M12 6a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15ZM12 10v4l2.500 1.500M9.500 3h5',
  profil: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.500 20c.8-3.500 3.700-5 7.500-5s6.700 1.500 7.500 5',
  geri: 'M15 5l-7 7 7 7',
  ileri: 'M9 5l7 7-7 7',
  disari: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  kitap: 'M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM4 19a2 2 0 0 1 2-2h13',
  durum: 'M4 20V10M10 20V4M16 20v-8M21 20H3',
  gecmis: 'M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4.500l3 1.800',
  program: 'M4 6h16v14H4ZM4 10.500h16M8.500 3.500V8M15.500 3.500V8',
  hazirlik: 'M4 6.500l1.500 1.500L8 5M4 13.500 5.500 15 8 12M11.500 6.500H20M11.500 13.500H20M11.500 19.500H20M5 19.500h1.500',
  rehber: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM15.500 8.500l-2 5-5 2 2-5Z',
  pano: 'M4 4h7v9H4ZM13 4h7v5h-7ZM13 11h7v9h-7ZM4 15h7v5H4Z',
  sil: 'M6 6l12 12M18 6 6 18',
} as const

export type IkonAd = keyof typeof YOL

export default function Ikon({ ad, boy = 22 }: { ad: IkonAd; boy?: number }) {
  return (
    <svg className="ikon" width={boy} height={boy} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={YOL[ad]} />
    </svg>
  )
}
