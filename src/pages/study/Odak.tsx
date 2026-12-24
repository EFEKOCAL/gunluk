import { useSearchParams } from 'react-router-dom'
import { KENDINE_GEL_URL } from '../../study'
import Frame from './Frame'

// ?dk=..&ders=.. gelirse Kendine Gel'in blok formu bunlar seçili açılır; hatirla=1 görev alanını da doldurur.
export default function Odak() {
  const [q] = useSearchParams()
  const dk = q.get('dk')
  const url = dk ? `${KENDINE_GEL_URL}#/blok/${encodeURIComponent(dk)}/${encodeURIComponent(q.get('ders') ?? '')}${q.get('hatirla') ? '/hatirla' : ''}` : KENDINE_GEL_URL
  return <Frame url={url} title="Odak" />
}
