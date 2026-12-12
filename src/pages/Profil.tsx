import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../supabase'
import { parseNum, toInput } from '../format'
import { loadProfile } from '../profile'
import { todayStr } from '../date'
import { computeTrend, trendAt } from '../trend'
import { ACTIVITY, RATES, targetsFor } from '../nutrition'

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
  const [activity, setActivity] = useState('')
  const [rate, setRate] = useState('')
  const [kcalT, setKcalT] = useState('')
  const [proteinT, setProteinT] = useState('')
  const [ana, setAna] = useState<number | null>(null) // bugüne kadarki ana kilo (öneri hesabı için)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    setReady(false)
    setLoadError('')
    Promise.all([
      loadProfile(),
      supabase.from('weights').select('date,kg').order('date', { ascending: true }),
    ]).then(([{ profile: p, error }, w]) => {
      if (cancelled) return
      if (error) return setLoadError(error)
      if (w.error) return setLoadError('Kilolar yüklenemedi: ' + w.error.message)
      setAna(trendAt(computeTrend((w.data ?? []).map((r) => ({ date: r.date, kg: Number(r.kg) }))), todayStr()))
      if (p) {
        setHeight(toInput(p.height_cm))
        setBirth(p.birth_date ?? '')
        setSex(p.sex ?? '')
        setGoal(toInput(p.goal_kg))
        setWeekday(String(p.measure_weekday))
        setActivity(p.activity_level == null ? '' : String(p.activity_level))
        setRate(p.target_rate == null ? '' : String(p.target_rate))
        setKcalT(toInput(p.kcal_target))
        setProteinT(toInput(p.protein_target))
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
    const kt = parseNum(kcalT)
    const pt = parseNum(proteinT)
    if (kt != null && !(Number.isInteger(kt) && kt >= 800 && kt <= 6000)) return setError('Kalori hedefi 800 ile 6000 arasında tam sayı olmalı.')
    if (pt != null && !(Number.isInteger(pt) && pt >= 20 && pt <= 400)) return setError('Protein hedefi 20 ile 400 arasında tam sayı olmalı.')
    setBusy(true)
    setError('')
    const { error } = await supabase.from('profiles').upsert(
      {
        height_cm: h,
        birth_date: birth || null,
        sex: sex || null,
        goal_kg: g,
        measure_weekday: Number(weekday),
        activity_level: activity ? Number(activity) : null,
        target_rate: rate === '' ? null : Number(rate),
        kcal_target: kt,
        protein_target: pt,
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
  const t = targetsFor(
    {
      sex: sex === 'erkek' || sex === 'kadin' ? sex : null,
      height_cm: parseNum(height),
      birth_date: birth || null,
      activity_level: activity ? Number(activity) : null,
      target_rate: rate === '' ? null : Number(rate),
      kcal_target: null,
      protein_target: null,
    },
    ana,
  )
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
          <h2>Beslenme hedefi</h2>
          <label>Aktivite düzeyi
            <select value={activity} onChange={(e) => setActivity(e.target.value)}>
              <option value="">Seçilmedi</option>
              {ACTIVITY.map((a) => <option key={a.level} value={a.level}>{a.label} — {a.desc}</option>)}
            </select>
          </label>
          <label>Hedef hız (kg/hafta)
            <select value={rate} onChange={(e) => setRate(e.target.value)}>
              <option value="">Seçilmedi</option>
              {RATES.map((r) => (
                <option key={r} value={r}>{r === 0 ? '0 (kiloyu koru)' : r.toLocaleString('tr-TR', { signDisplay: 'always' }).replace('-', '−')}</option>
              ))}
            </select>
            <small>Eksi: kilo verme, artı: alma.</small>
          </label>
          <p className="muted">
            <small>
              {t.sugKcal != null || t.sugProtein != null ? (
                <>
                  Önerilen: {t.sugKcal != null ? `${t.sugKcal.toLocaleString('tr-TR')} kcal` : '— kcal'} · {t.sugProtein != null ? `${t.sugProtein} g protein` : '— protein'}
                  {t.sugKcal == null && ` (kalori için eksik: ${t.missing.join(', ')})`}
                </>
              ) : (
                `Öneri için eksik: ${t.missing.join(', ')}`
              )}
            </small>
          </p>
          {t.clamped && <p className="error"><small>Önerilen kalori güvenli alt sınıra ({sex === 'erkek' ? '1500' : '1200'} kcal) takıldı; hedef hızı yavaşlatmayı düşün.</small></p>}
          <label>Kalori hedefi (boş bırakılırsa önerilen kullanılır)
            <input inputMode="numeric" placeholder={t.sugKcal != null ? String(t.sugKcal) : ''} value={kcalT} onChange={(e) => setKcalT(e.target.value)} />
          </label>
          <label>Protein hedefi (g, boş = önerilen)
            <input inputMode="numeric" placeholder={t.sugProtein != null ? String(t.sugProtein) : ''} value={proteinT} onChange={(e) => setProteinT(e.target.value)} />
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
