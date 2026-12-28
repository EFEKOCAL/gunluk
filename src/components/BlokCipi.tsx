import { Link } from 'react-router-dom'
import { alarmiSustur, miniAyarla, useBlokDurumu, useMini } from '../data/blokDurumu'
import { dersAdi, dersYolu } from '../dersler'
import { acikDers } from '../pages/study/KaynakFrame'
import Ikon from './Ikon'

// Üst çubukta blok ile ders arasındaki tek dokunuşluk geçiş; iki yönde de aynı yerde durur.
// Blok ekranında "Dersi aç" (blok sürüyorsa onun dersi, değilse kalınan yer), başka her sayfada bloğun durumu, blok yokken Dersler'de "Blok başlat";
// ikisi de mini blok penceresini açar (OdakFrame), sayfadan çıkılmaz.
export default function BlokCipi({ yol, misafir }: { yol: string; misafir: boolean }) {
  const d = useBlokDurumu()
  const mini = useMini()

  if (yol === '/calisma/odak') {
    if (misafir) return null
    return <Link to={d?.tur === 'blok' ? dersYolu(d.ders) : '/dersler'} className="blok-cipi"><Ikon ad="calisma" boy={18} />Dersi aç</Link>
  }
  if (d) return (
    <button type="button" className={d.tur === 'alarm' ? 'blok-cipi dolu' : 'blok-cipi'} aria-expanded={mini != null}
      onClick={() => {
        if (d.tur === 'alarm') alarmiSustur()
        miniAyarla(mini != null && d.tur !== 'alarm' ? null : '#/odak')
      }}
      aria-label={d.tur === 'blok' ? `Blok: ${d.metin}` : undefined}>
      <Ikon ad="sayac" boy={18} />{d.metin}
    </button>
  )
  if (yol !== '/dersler') return null
  return (
    <button type="button" className="blok-cipi" aria-expanded={mini != null} onClick={() => {
      if (mini != null) { miniAyarla(null); return }
      const ders = dersAdi(acikDers()) // dokunulduğu anda açık olan ders seçili gelir
      miniAyarla(ders ? `#/blok//${encodeURIComponent(ders)}` : '#/blok')
    }}>
      <Ikon ad="sayac" boy={18} />Blok başlat
    </button>
  )
}
