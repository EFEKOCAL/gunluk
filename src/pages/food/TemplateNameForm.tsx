import { useState, type FormEvent } from 'react'

// Satır içi şablon adı formu (kaydet / yeniden adlandır). existing verilirse aynı ad için ikinci basışla üzerine yazma onayı istenir.
export default function TemplateNameForm({ initial, existing, onSave, onCancel }: {
  initial: string
  existing: { name: string }[]
  onSave: (name: string) => Promise<void> | void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [confirmFor, setConfirmFor] = useState('') // üzerine yazma onayı beklenen ad
  const key = name.trim().toLocaleLowerCase('tr')
  const clash = key !== '' && existing.some((t) => t.name.toLocaleLowerCase('tr') === key)
  const asking = clash && confirmFor === key

  async function submit(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n || busy) return
    if (clash && !asking) return setConfirmFor(key)
    setBusy(true)
    await onSave(n)
    setBusy(false)
  }

  return (
    <form className="form" onSubmit={submit} style={{ flex: 1 }}>
      <input autoFocus aria-label="Şablon adı" maxLength={80} value={name} onChange={(e) => { setName(e.target.value); setConfirmFor('') }} />
      {asking && <p className="muted" style={{ margin: 0 }}><small>Bu adda şablon var, üzerine yazılsın mı?</small></p>}
      <div className="row2">
        <button type="button" onClick={onCancel}>Vazgeç</button>
        <button className="primary" disabled={busy || !name.trim()}>{asking ? 'Üzerine yaz' : 'Kaydet'}</button>
      </div>
    </form>
  )
}
