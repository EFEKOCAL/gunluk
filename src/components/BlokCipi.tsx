import { Link, useNavigate } from 'react-router-dom'
import { alarmiSustur, useBlokDurumu } from '../data/blokDurumu'
import { dersAdi, dersYolu } from '../dersler'
import { acikDers } from '../pages/study/KaynakFrame'
import Ikon from './Ikon'

// Üst çubukta blok ile ders arasındaki tek dokunuşluk geçiş; iki yönde de aynı yerde durur.
// Blok ekranında "Dersi aç" (blok sürüyorsa onun dersi, değilse kalınan yer), başka her sayfada bloğun durumu, blok yokken Dersler'de "Blok başlat".
export default function BlokCipi({ yol, misafir }: { yol: string; misafir: boolean }) {
  const d = useBlokDurumu()
  const navigate = useNavigate()

  if (yol === '/calisma/odak') {
    if (misafir) return null
    return <Link to={d?.tur === 'blok' ? dersYolu(d.ders) : '/dersler'} className="blok-cipi"><Ikon ad="calisma" boy={18} />Dersi aç</Link>
  }
  if (d) return (
    <Link to="/calisma/odak?ekran=odak" className={d.tur === 'alarm' ? 'blok-cipi dolu' : 'blok-cipi'} onClick={() => { if (d.tur === 'alarm') alarmiSustur() }}
      aria-label={d.tur === 'blok' ? `Bloğa dön: ${d.metin}` : undefined} title="Bloğa dön">
      <Ikon ad="sayac" boy={18} />{d.metin}
    </Link>
  )
  if (yol !== '/dersler') return null
  return (
    <button type="button" className="blok-cipi" onClick={() => {
      const ders = dersAdi(acikDers()) // dokunulduğu anda açık olan ders seçili gelir
      navigate(ders ? `/calisma/odak?ders=${encodeURIComponent(ders)}` : '/calisma/odak?ekran=blok')
    }}>
      <Ikon ad="sayac" boy={18} />Blok başlat
    </button>
  )
}
