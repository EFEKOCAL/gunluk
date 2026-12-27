import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { parseNum, toInput } from '../format'
import { addDays, parseDate, todayStr } from '../date'
import { computeTrend, trendAt } from '../trend'
import { fmt } from '../format'
import { PACE_AL, PACE_VER, PROTEIN_PRESETS, effectiveWeight, measuredExpenditure, targetsFor, weeklyRateFromGoal, type Measurement } from '../nutrition'
import { PROFILE_KEY, useProfile } from '../data/profile'
import { useWeightWindow } from '../data/weights'
import { useIntake } from '../data/intake'
import { getTema, setTema, type Tema } from '../theme'
import { clearLocalData, exportLocal, hasLocalData, importLocal, useGuest, useOrnek } from '../data/local'
import { ornegeGec } from '../data/ornek'
import Ikon from '../components/Ikon'
import Login from './Login'

const TEMALAR: [Tema, string][] = [['koyu', 'Koyu'], ['acik', 'Açık'], ['sistem', 'Sistem']]
const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']

export default function Profil() {
  const [tema, setTemaState] = useState<Tema>(getTema)
  const qc = useQueryClient()
  const guest = useGuest()
  const ornek = useOrnek()
  const [girisAcik, setGirisAcik] = useState(false)
  const [yedekErr, setYedekErr] = useState('')
  const today = todayStr()
  const profileQ = useProfile()
  const wQ = useWeightWindow(today) // trend için son 120 gün yeter (data/weights.ts)
  const intakeQ = useIntake(addDays(today, -28), addDays(today, -1))
  const [initialized, setInitialized] = useState(false) // form alanları yalnızca ilk yüklemede doldurulur (arka plan yenilemesi yazdıklarını ezmesin)
  const [height, setHeight] = useState('')
  const [birth, setBirth] = useState('')
  const [sex, setSex] = useState('')
  const [goal, setGoal] = useState('')
  const [weekday, setWeekday] = useState('1')
  const [pace, setPace] = useState('') // '' = önerilen
  const [kcalT, setKcalT] = useState('')
  const [proteinT, setProteinT] = useState('')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  const trend = useMemo(() => computeTrend(wQ.data ?? []), [wQ.data])
  const ana = trendAt(trend, today) // bugüne kadarki ana kilo (öneri hesabı için)
  const measure: Measurement = useMemo(() => measuredExpenditure(intakeQ.data ?? [], trend, today), [intakeQ.data, trend, today])
  const loadError = profileQ.error?.message ?? wQ.error?.message ?? intakeQ.error?.message ?? ''
  const ready = initialized && !wQ.isPending && !intakeQ.isPending

  useEffect(() => {
    if (initialized || profileQ.isPending || profileQ.isError) return
    const p = profileQ.data
    if (p) {
      setHeight(toInput(p.height_cm))
      setBirth(p.birth_date ?? '')
      setSex(p.sex ?? '')
      setGoal(toInput(p.goal_kg))
      setWeekday(String(p.measure_weekday))
      setPace(p.pace_pct == null ? '' : String(p.pace_pct))
      setKcalT(toInput(p.kcal_target))
      setProteinT(toInput(p.protein_target))
    }
    setInitialized(true)
  }, [initialized, profileQ.isPending, profileQ.isError, profileQ.data])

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
    // Hız seçimi yönle uyumlu değilse (ör. hedef değişti) önerilene dön.
    const opts = ana != null ? (weeklyRateFromGoal(ana, g, null).mode === 'al' ? PACE_AL : PACE_VER) : PACE_VER
    const paceSave = pace !== '' && opts.some((o) => o.pct === Number(pace)) ? Number(pace) : null
    setBusy(true)
    setError('')
    const { error } = await supabase.from('profiles').upsert(
      {
        height_cm: h,
        birth_date: birth || null,
        sex: sex || null,
        goal_kg: g,
        measure_weekday: Number(weekday),
        pace_pct: paceSave,
        kcal_target: kt,
        protein_target: pt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    )
    setBusy(false)
    if (error) return setError('Kaydedilemedi: ' + error.message)
    qc.invalidateQueries({ queryKey: PROFILE_KEY })
    setOk('Kaydedildi.')
  }

  function yedekAl() {
    const blob = new Blob([exportLocal()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `gunluk-yedek-${todayStr()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function yedekYukle(file: File | undefined) {
    setYedekErr('')
    if (!file) return
    try {
      const text = await file.text()
      if (hasLocalData() && !confirm('Bu cihazdaki mevcut veriler yedektekilerle değiştirilsin mi? Bu geri alınamaz.')) return
      importLocal(text)
      window.location.reload() // formlar ve önbellek yeni veriyle yüklensin
    } catch (e) {
      setYedekErr(e instanceof Error ? e.message : String(e))
    }
  }

  const guestCard = ornek ? (
    <section className="card">
      <h2>Örnek veriler</h2>
      <p>Gördüğün kayıtlar uydurma; uygulama doluyken nasıl göründüğünü anlatır. Ekleyip değiştirebilirsin, her gün baştan kurulur. Kendi kaydına geçince boş bir sayfayla başlarsın, veriler yalnızca bu tarayıcıda durur.</p>
      <button className="primary" onClick={() => ornegeGec(false)}>Kendi kaydıma başla</button>
    </section>
  ) : guest && (
    <section className="card">
      <p style={{ marginTop: 0 }}>Misafir modundasın. Verilerin yalnızca bu cihazda (tarayıcında) tutulur, sunucuya gönderilmez. Tarayıcı verilerini silersen ya da başka cihaza geçersen verilerin gelmez; yedek almak için dışa aktar.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem' }}>
        <button className="primary" onClick={yedekAl}>Verilerimi dışa aktar</button>
        <label className="linkbtn" style={{ cursor: 'pointer', alignSelf: 'center' }}>
          Yedekten içe aktar
          <input type="file" accept="application/json,.json" hidden onChange={(e) => { yedekYukle(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <button className="linkbtn" onClick={() => ornegeGec(true)}>Örnek verileri göster</button>
      </div>
      {yedekErr && <p className="error">{yedekErr}</p>}
    </section>
  )

  if (loadError)
    return (
      <section className="card">
        <p className="error">{loadError}</p>
        <button onClick={() => { profileQ.refetch(); wQ.refetch(); intakeQ.refetch() }}>Tekrar dene</button>
      </section>
    )
  if (!ready) return <p className="muted center">Yükleniyor…</p>
  const goalNum = parseNum(goal)
  const goalKg = goalNum != null && goalNum > 20 && goalNum < 400 ? goalNum : null
  const pacePct = pace === '' ? null : Number(pace)
  const hNum = parseNum(height)
  const heightCm = hNum != null && hNum >= 100 && hNum <= 250 ? hNum : null
  const t = targetsFor({ goal_kg: goalKg, pace_pct: pacePct, kcal_target: null, protein_target: null, sex, height_cm: heightCm }, ana, measure)
  const refW = ana != null ? effectiveWeight(ana, heightCm) : null
  const dir = ana != null ? weeklyRateFromGoal(ana, goalKg, pacePct) : null
  const mode = dir?.mode ?? 'koru'
  const paceOpts = mode === 'al' ? PACE_AL : PACE_VER
  const defaultPct = mode === 'al' ? 0.25 : 0.5
  const pctText = (n: number) => n.toLocaleString('tr-TR')
  // Her seçenek için canlı özet: haftalık kg, günlük açık/fazla, hedefe varış.
  const paceInfo = (pct: number) => {
    if (ana == null || goalKg == null) return ''
    const kg = (pct * ana) / 100
    const kcal = Math.round((kg * 7700) / 7 / 10) * 10
    const weeks = Math.max(1, Math.round(Math.abs(ana - goalKg) / kg))
    const when = parseDate(addDays(todayStr(), weeks * 7)).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })
    return `~${fmt(kg, 1)} kg/hafta · günde ~${kcal} kcal ${mode === 'al' ? 'fazla' : 'açık'} · hedefe ~${weeks} hafta (${when})`
  }
  return (
    <div className="genis profil-izgara">
      {guestCard}
      <section className="card">
        <h2>Görünüm</h2>
        <div className="ranges">
          {TEMALAR.map(([k, ad]) => (
            <button key={k} type="button" className={tema === k ? 'active' : ''} aria-pressed={tema === k} onClick={() => { setTema(k); setTemaState(k) }}>{ad}</button>
          ))}
        </div>
      </section>
      <Link to="/profil/nasil-calisiyor" className="card nasil-link">
        <span>Uygulama nasıl çalışıyor<small className="muted">hesaplar, kaynaklar, hata payları, veri akışı</small></span>
        <Ikon ad="ileri" boy={18} />
      </Link>
      <form onSubmit={submit}>
        <section className="card form">
          <h2>Kişisel</h2>
          <div className="row2">
          <label>Boy (cm)
            <input inputMode="decimal" placeholder="180" value={height} onChange={(e) => setHeight(e.target.value)} />
          </label>
          <label>Doğum tarihi
            <input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} />
          </label>
          </div>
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
        </section>
        <section className="card form">
          <h2>Beslenme hedefi</h2>
          {t.measure.ready ? (
            <div>
              <p className="big">{t.measure.kcal.toLocaleString('tr-TR')} <small>kcal/gün</small></p>
              <p className="muted"><small>ölçülen harcama · son {t.measure.windowDays} gün, {t.measure.logged} gün kayıt</small></p>
            </div>
          ) : (
            <div className="muted">
              <strong>Keşif dönemi</strong>
              <p>
                <small>
                  Kalori hedefi, yediklerin ve kilondaki değişimden hesaplanacak. Bunun için en az {t.measure.needLogged} gün yemek kaydı ve {t.measure.needWeighIns} tartı gerekiyor:
                  şu an {t.measure.logged}/{t.measure.needLogged} gün · {t.measure.weighIns}/{t.measure.needWeighIns} tartı. Bu sürede normal beslen, yediklerini eksiksiz gir, sabah tartıl.
                </small>
              </p>
            </div>
          )}
          <details>
          <summary>Bu değerler nereden geliyor?</summary>
          <p className="muted"><small>Kayıtların hep aynı şekilde eksikse bile sonuç bozulmaz: ölçülen harcama da aynı oranda düşük çıkar ve hedef buna göre ayarlanır. Önemli olan tutarlılık.</small></p>
          <p className="muted"><small>Sağlıklı aralık haftada vücut ağırlığının %0,5–1'idir. Yüzde olduğu için kilo düştükçe hız da kendiliğinden yavaşlar.</small></p>
          </details>
          {mode === 'koru' ? (
            <p className="muted">
              <small>
                {goalKg == null
                  ? 'Hedef kilo girersen sağlıklı hız önerilir. Şimdilik kilo koruma (denge kalorisi) hesaplanır.'
                  : ana == null
                    ? 'Hız önerisi için bir kilo kaydı gerekli.'
                    : 'Hedefine yakınsın: kilonu korumak için denge kalorisi önerilir.'}
              </small>
            </p>
          ) : (
            <fieldset className="portions">
              <legend>{mode === 'al' ? 'Hedef kilo alma hızı' : 'Hedef kilo verme hızı'}</legend>
              {paceOpts.map((o) => {
                const checked = o.pct === (paceOpts.some((x) => x.pct === pacePct) ? pacePct : defaultPct)
                return (
                  <label key={o.pct} className="radio">
                    <input
                      type="radio"
                      name="pace"
                      checked={checked}
                      onChange={() => setPace(o.pct === defaultPct ? '' : String(o.pct))}
                    />
                    <span>
                      {o.label} · %{pctText(o.pct)}
                      <small className="alt">{paceInfo(o.pct)}</small>
                    </span>
                  </label>
                )
              })}
              {mode === 'ver' && dir?.pct === 1 && (
                <p className="error"><small>Kas kaybı ve yorgunluk riski artar; protein hedefini yüksek tut.</small></p>
              )}
            </fieldset>
          )}
          <p className="muted">
            <small>
              {t.sugKcal != null && <>Önerilen hedef: {t.sugKcal.toLocaleString('tr-TR')} kcal</>}
              {t.floored && <> (güvenli alt sınır; seçtiğin hız bunun altını gerektiriyor, daha yavaş bir hız seç)</>}
              {t.sugKcal != null && t.sugProtein != null && ' · '}
              {t.sugProtein != null ? `${t.sugProtein} g protein` : t.sugKcal == null ? 'Öneri için bir kilo kaydı gerekli.' : ''}
            </small>
          </p>
          <label>Kalori hedefi (boş bırakılırsa önerilen kullanılır)
            <input inputMode="numeric" placeholder={t.sugKcal != null ? String(t.sugKcal) : ''} value={kcalT} onChange={(e) => setKcalT(e.target.value)} />
          </label>
          <label>Protein hedefi (g, boş = önerilen)
            <input inputMode="numeric" placeholder={t.sugProtein != null ? String(t.sugProtein) : ''} value={proteinT} onChange={(e) => setProteinT(e.target.value)} />
          </label>
          {refW && (
            <>
              <div className="ranges wrap">
                {PROTEIN_PRESETS.map((o) => {
                  const g = Math.round(o.perKg * refW.kg)
                  return (
                    <button key={o.perKg} type="button" className={proteinT === String(g) ? 'active' : ''} onClick={() => setProteinT(String(g))}>
                      {o.label} · {g} g
                    </button>
                  )
                })}
              </div>
              <p className="aciklama">
                <small>
                  {PROTEIN_PRESETS.map((o) => `${o.label} ${o.perKg.toLocaleString('tr-TR')} g/kg${o.note ? ` (${o.note})` : ''}`).join(' · ')}.
                  {' '}Hesap {refW.adjusted ? `düzeltilmiş kiloyla yapıldı: ${fmt(refW.kg, 1)} kg (BKİ 25 üstünde fazla kilonun üçte biri sayılır).` : `ana kiloyla yapıldı: ${fmt(refW.kg, 1)} kg.`}
                </small>
              </p>
            </>
          )}
          {error && <p className="error">{error}</p>}
          {ok && <p className="ok">{ok}</p>}
          <button className="primary" disabled={busy}>Kaydet</button>
        </section>
      </form>
      {!guest ? (
        <button className="danger" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Çıkış</button>
      ) : girisAcik ? (
        <Login onCancel={() => setGirisAcik(false)} />
      ) : (
        <p className="center"><button className="linkbtn" onClick={() => setGirisAcik(true)}>Site sahibi girişi</button></p>
      )}
      {guest && !ornek && (
        <p className="center" style={{ marginTop: '2rem' }}>
          <button
            className="linkbtn danger"
            onClick={() => {
              if (!confirm('Bu cihazdaki tüm veriler silinsin mi? Bu geri alınamaz.')) return
              clearLocalData()
              window.location.reload() // formlar ve önbellek boş veriyle yeniden yüklensin
            }}
          >
            Bu cihazdaki verileri sil
          </button>
        </p>
      )}
    </div>
  )
}
