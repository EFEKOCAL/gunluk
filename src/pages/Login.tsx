import { useState, type FormEvent } from 'react'
import { supabase } from '../supabase'

// Site sahibi girişi (Profil içinde açılır). Başarılı girişte App oturumu algılar ve üye moduna geçer.
export default function Login({ onCancel }: { onCancel: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError('Giriş yapılamadı: e-posta veya şifre hatalı.')
    setBusy(false)
  }

  return (
    <form className="card form" onSubmit={submit}>
      <label>E-posta
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>Şifre
        <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Giriliyor…' : 'Giriş yap'}</button>
      <button type="button" disabled={busy} onClick={onCancel}>Vazgeç</button>
    </form>
  )
}
