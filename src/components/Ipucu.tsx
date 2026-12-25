import type { ReactNode } from 'react'

// Grafik ipucu kutusu (recharts Tooltip içeriği): üstte tarih/dönem, altında değerler.
export default function Ipucu({ baslik, children }: { baslik: string; children: ReactNode }) {
  return <div className="ipucu-kutu"><strong>{baslik}</strong>{children}</div>
}
