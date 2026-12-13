import { useState } from 'react'
import { queryClient } from '../data/client'
import { clearLocalData, hasLocalData } from '../data/local'
import { transferGuestData } from '../data/transfer'

// Giriş yapıldığında bu cihazda misafir verisi varsa aktarma sorusu. "Sonra" bu açılış için kapatır; sonraki açılışta yine sorulur.
export default function GuestTransfer() {
  const [open, setOpen] = useState(hasLocalData)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  if (!open) return null

  async function transfer() {
    setBusy(true)
    setError('')
    const r = await transferGuestData()
    setBusy(false)
    if (r.error) return setError('Aktarılamadı, veriler bu cihazda duruyor: ' + r.error)
    queryClient.invalidateQueries()
    setMsg(`${r.inserted.toLocaleString('tr-TR')} kayıt aktarıldı` + (r.skipped ? `, hesabında zaten olduğu için ${r.skipped.toLocaleString('tr-TR')} kayıt atlandı.` : '.'))
  }

  function discard() {
    if (!confirm('Bu cihazdaki misafir verileri silinsin mi? Bu geri alınamaz.')) return
    clearLocalData()
    setOpen(false)
  }

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="Misafir verilerini aktar">
      <div className="card modal">
        {msg ? (
          <>
            <p className="ok">{msg}</p>
            <button className="primary" onClick={() => setOpen(false)}>Tamam</button>
          </>
        ) : (
          <>
            <h2>Misafir verileri</h2>
            <p>Bu cihazdaki misafir verilerini hesabına aktaralım mı?</p>
            <p className="muted"><small>Hesabında aynı gün ya da aynı adla kayıt varsa hesabındaki kalır, o kayıt atlanır.</small></p>
            {error && <p className="error">{error}</p>}
            <div className="modal-actions">
              <button className="primary" disabled={busy} onClick={transfer}>{busy ? 'Aktarılıyor…' : 'Aktar'}</button>
              <button className="danger" disabled={busy} onClick={discard}>Sil</button>
              <button disabled={busy} onClick={() => setOpen(false)}>Sonra</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
