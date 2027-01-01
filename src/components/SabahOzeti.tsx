import { useState } from 'react'
import { NORMAL_EN_AZ, SORULAR, normalHesapla, yanitli, type Checkin } from '../checkin'
import { fmt } from '../format'
import { SabahEkrani } from './SabahEkrani'

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const gap = { margin: '.75rem 0 0' }

// Dinlenme kartındaki satır: bugünün yanıtları (düzeltme) ve kişisel normal. Tek günün puanı yorumlanmaz.
export default function SabahOzeti({ today, checkin, son28, pending, error }: { today: string; checkin: Checkin | null; son28: Checkin[]; pending: boolean; error: unknown }) {
  const [open, setOpen] = useState(false)
  if (error) return <p className="error" style={gap}>{msg(error)}</p>
  if (pending) return <p className="muted" style={gap}>Sabah soruları: yükleniyor…</p>

  const tamam = yanitli(checkin)
  const satirlar = SORULAR.map((s) => ({ s, n: normalHesapla(son28, today, s.key) }))
  const hazir = satirlar[0].n != null
  const sayi = son28.filter(yanitli).length

  return (
    <>
      <div className="emptyrow" style={gap}>
        <p>
          Sabah soruları
          <small className="alt">{checkin?.sharp ? 'Keskin ya da eklemde ağrı · koşu önerisi durdu' : tamam ? 'bugün yanıtlandı' : 'bugün yanıtlanmadı'}</small>
        </p>
        <button type="button" className="small" onClick={() => setOpen(true)}>{tamam ? 'Düzenle' : 'Yanıtla'}</button>
      </div>
      {hazir ? (
        <details>
          <summary>Normalin</summary>
          <table className="sabah-normal">
            <thead><tr><th scope="col">5 en iyi</th><th scope="col">Normal</th><th scope="col">Son 7 gün</th><th scope="col" aria-label="Durum" /></tr></thead>
            <tbody>
              {satirlar.map(({ s, n }) => n && (
                <tr key={s.key}>
                  <th scope="row">{s.kisa}</th>
                  <td>{fmt(n.normal)}</td>
                  <td>{n.son != null ? fmt(n.son) : '—'}</td>
                  <td className={n.durum === 'normalinde' ? 'muted' : undefined}>{n.durum}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="aciklama">Normal, son 7 günden önceki 3 haftanın ortalamasıdır. Küçük farklar normal sayılır.</p>
        </details>
      ) : (
        <p className="aciklama">Normalin yaklaşık 3 haftada belli olur: son 4 haftada {sayi} sabah yanıtladın, en az {NORMAL_EN_AZ} sabah ve üstüne son 7 gün gerekiyor.</p>
      )}
      {open && <SabahEkrani today={today} bolumler={{ sorular: true, tarti: false, olcu: false }} checkin={checkin} onClose={() => setOpen(false)} />}
    </>
  )
}
