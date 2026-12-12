import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../supabase'
import { parseNum, toInput } from '../format'
import { loadProfile } from '../profile'

const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']

export default function Profil() {
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [nonce, setNonce] = useState(0)
  const [height, setHeight] = useState('')
  const [birth, setBirth] = useState('')
  const [sex, setSex] = useState('')
  const [goal, setGoal] = useState('')
  const [weekday, setWeekday] = useState('1')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    setReady(false)
    setLoadError('')
    loadProfile().then(({ profile: p, error }) => {
      if (cancelled) return
      if (error) return setLoadError(error)
      if (p) {
        setHeight(toInput(p.height_cm))
        setBirth(p.birth_date ?? '')
        setSex(p.sex ?? '')
        setGoal(toInput(p.goal_kg))
        setWeekday(String(p.measure_weekday))
      }
      setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [nonce])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setOk('')
    const h = parseNum(height)
    const g = parseNum(goal)
    if (h != null && !(h >= 100 && h <= 250)) return setError('Boy 100 ile 250 cm arasında olmalı.')
    if (g != null && !(g > 20 && g < 400)) return setError('Hedef kilo 20 ile 400 arasında olmalı.')
    setBusy(true)
    setError('')
    const { error } = await supabase.from('profiles').upsert(
      {
        height_cm: h,
        birth_date: birth || null,
        sex: sex || null,
        goal_kg: g,
        measure_weekday: Number(weekday),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    )
    setBusy(false)
    if (error) return setError('Kaydedilemedi: ' + error.message)
    setOk('Kaydedildi.')
  }

  if (loadError)
    return (
      <section className="card">
        <p className="error">{loadError}</p>
        <button onClick={() => setNonce(nonce + 1)}>Tekrar dene</button>
      </section>
    )
  if (!ready) return <p className="muted center">Yükleniyor…</p>
  return (
    <>
      <section className="card">
        <h2>Profil</h2>
        <form className="form" onSubmit={submit}>
          <label>Boy (cm)
            <input inputMode="decimal" placeholder="180" value={height} onChange={(e) => setHeight(e.target.value)} />
          </label>
          <label>Doğum tarihi
            <input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} />
          </label>
          <label>Cinsiyet
            <select value={sex} onChange={(e) => setSex(e.target.value)}>
              <option value="">Seçilmedi</option>
              <option value="erkek">Erkek</option>
              <option value="kadin">Kadın</option>
            </select>
            <small>Vücut yağı formülü için gerekli.</small>
          </label>
          <label>Hedef kilo (kg, isteğe bağlı)
            <input inputMode="decimal" placeholder="70" value={goal} onChange={(e) => setGoal(e.target.value)} />
          </label>
          <label>Ölçüm günü
            <select value={weekday} onChange={(e) => setWeekday(e.target.value)}>
              {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
            </select>
            <small>İlk ölçüm bu güne denk gelir; sonra iki haftada bir hatırlatılır.</small>
          </label>
          {error && <p className="error">{error}</p>}
          {ok && <p className="ok">{ok}</p>}
          <button className="primary" disabled={busy}>Kaydet</button>
        </form>
      </section>
      <button className="danger" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Çıkış</button>
    </>
  )
}
