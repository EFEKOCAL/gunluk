import { useSearchParams } from 'react-router-dom'
import { KENDINE_GEL_URL } from '../../study'
import Frame from './Frame'

const EKRANLAR = ['pano', 'odak', 'blok', 'acil', 'program', 'hazirlik', 'rehber', 'gecmis'] // Odak'ın hash rotaları (kendine-gel app.js); pano = ana ekranı, odak = süren blok

// ?ekran= Odak'ın bir ekranını doğrudan açar (Çalışma girişindeki araçlar).
// ?dk=..&ders=.. gelirse Kendine Gel'in blok formu bunlar seçili açılır; hatirla=1 görev alanını da doldurur.
export default function Odak() {
  const [q] = useSearchParams()
  const dk = q.get('dk')
  const ekran = q.get('ekran')
  const url = ekran && EKRANLAR.includes(ekran) ? `${KENDINE_GEL_URL}#/${ekran === 'pano' ? '' : ekran}` : dk ? `${KENDINE_GEL_URL}#/blok/${encodeURIComponent(dk)}/${encodeURIComponent(q.get('ders') ?? '')}${q.get('hatirla') ? '/hatirla' : ''}` : KENDINE_GEL_URL
  return <Frame url={url} title="Odak" />
}
