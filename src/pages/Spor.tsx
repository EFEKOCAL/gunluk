import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Line, LineChart, Rectangle, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, type BarShapeProps } from 'recharts'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { addDays, addMonths, formatDate, parseDate, toDateStr, todayStr, weekStart } from '../date'
import Ipucu from '../components/Ipucu'
import { fmt, fmtDuration } from '../format'
import { fetchAllPages } from '../lib/fetchAll'
import { STRAVA_KEY } from '../data/strava'
import {
  ACTIVITY_COLUMNS, PACE_TYPES, SPEED_TYPES, activityDate, callStrava, connectUrl, fetchStravaStatus, fmtKm, fmtPace, kmhOf,
  paceOf, sportLabel, stravaClientId, toActivity, type Activity, type StravaStatus,
} from '../strava'
import { TAG_HINTS, trainingTags, zoneBounds } from '../sport'
import { clearStravaReturn, useStravaReturn } from '../stravaReturn'
import { useGuest } from '../data/local'
import { IntensityChart, KosuAlismaKarti, KosuTrendi, LoadCard, NextWorkoutCard, ReadinessCard, RunCards, WeekCard, WhoCard, useKosuDurumu } from '../components/SporKartlari'
import GymKarti from '../components/GymKarti'
import { useGym } from '../data/gym'
import { gymlaBirlestir } from '../gym'
import VucutHaritasi from '../components/VucutHaritasi'
import { AktiviteTablosu, SonAktiviteler } from '../components/AktiviteTablosu'
import { genisMi, useGenis } from '../genis'

const WHO_KEY = 'spor_dso_goster'

const SEKMELER = [['harita', 'Harita'], ['bugun', 'Bugün'], ['gelisim', 'Gelişim'], ['gecmis', 'Geçmiş']] as const

const ZONE_NAMES = ['Z1 Toparlanma', 'Z2 Dayanıklılık', 'Z3 Tempo', 'Z4 Eşik', 'Z5 Anaerobik']

const RANGES = [
  { key: '1H', label: '1H' },
  { key: '2H', label: '2H' },
  { key: '3H', label: '3H' },
  { key: '1A', label: '1A' },
  { key: '3A', label: '3A' },
  { key: '1Y', label: '1Y' },
  { key: 'all', label: 'Tümü' },
] as const
type RangeKey = (typeof RANGES)[number]['key']

function rangeStart(key: RangeKey): string | null {
  const t = todayStr()
  if (key === '1H') return addDays(t, -7)
  if (key === '2H') return addDays(t, -14)
  if (key === '3H') return addDays(t, -21)
  if (key === '1A') return addMonths(t, -1)
  if (key === '3A') return addMonths(t, -3)
  if (key === '1Y') return addMonths(t, -12)
  return null
}

async function fetchAll(): Promise<Activity[]> {
  const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
    supabase.from('activities').select(ACTIVITY_COLUMNS).order('start_date_local', { ascending: false }).order('id', { ascending: false }),
  )
  if (error) throw new Error(error.message)
  return data.map(toActivity)
}

// Düz eksen: alt/üst sınır ve yuvarlak adımlı çentikler.
function axisOf(vals: number[], steps: number[]) {
  let lo = Math.min(...vals)
  let hi = Math.max(...vals)
  const pad = Math.max((hi - lo) * 0.1, steps[0])
  lo = Math.max(0, lo - pad)
  hi += pad
  const step = steps.find((s) => (hi - lo) / s <= 6) ?? steps[steps.length - 1]
  lo = Math.floor(lo / step) * step
  hi = Math.ceil(hi / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v)
  return { domain: [lo, hi] as [number, number], ticks }
}


export default function Spor() {
  const qc = useQueryClient()
  const ret = useStravaReturn()
  const guest = useGuest()
  const [status, setStatus] = useState<StravaStatus | null>(null)
  const [acts, setActs] = useState<Activity[]>([])
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [sel, setSel] = useState('all')
  const [range, setRange] = useState<RangeKey>('3A')
  const [shown, setShown] = useState(30)
  const [nabizGor, setNabizGor] = useState<'toplam' | 'hafta'>(() => (genisMi() ? 'hafta' : 'toplam')) // geniş ekranda yanındaki haftalık süreyle aynı eksende okunur
  const genis = useGenis()
  const [who, setWho] = useState(() => localStorage.getItem(WHO_KEY) === '1') // DSÖ kartı varsayılan kapalı

  const [params, setParams] = useSearchParams()
  const sekme = SEKMELER.find(([x]) => x === params.get('sekme'))?.[0] ?? 'harita' // Spor 3B vücut haritasıyla açılır
  const gym = useGym().data
  const gymli = useMemo(() => gymlaBirlestir(acts, gym ?? []), [acts, gym]) // harita, kuvvet günleri ve koşu önerisi için; sayılar ve listeler acts'ten
  const kosu = useKosuDurumu(gymli)
  const donus = kosu.plan != null

  const reqId = useRef(0) // yalnızca en son yükleme isteğinin yanıtı yazılır
  const load = useCallback(async () => {
    const id = ++reqId.current
    try {
      // Durum strava_status() RPC'sinden; ortak önbelleğe de yazılır (Gün sayfası aynı bilgiyi kullanır).
      const s = await qc.fetchQuery({ queryKey: STRAVA_KEY, queryFn: fetchStravaStatus, staleTime: 0 })
      const list = await fetchAll() // bağlantı kesilse de kayıtlı aktiviteler gösterilir
      if (reqId.current !== id) return
      setStatus(s)
      setActs(list)
      setError('')
    } catch (e) {
      if (reqId.current !== id) return
      setError('Yüklenemedi: ' + (e instanceof Error ? e.message : String(e)))
    }
  }, [qc])

  useEffect(() => {
    load()
  }, [load])

  // Kod değişimi bitince (başarı ya da hata) durumu yenile: bağlantı kaydedildiyse hata olsa da "bağlı" görünür.
  useEffect(() => {
    if (ret?.status === 'done' || ret?.status === 'error') load()
  }, [ret?.status, load])

  async function sync() {
    setBusy(true)
    setInfo('')
    try {
      const r = await callStrava<{ imported: number; added?: number; zones?: number }>({ action: 'sync' })
      setInfo((r.added ? `${r.added.toLocaleString('tr-TR')} yeni aktivite eklendi.` : 'Yeni aktivite yok.') + (r.zones ? ` ${r.zones.toLocaleString('tr-TR')} aktivitenin nabız bölgeleri alındı.` : ''))
      await load()
    } catch (e) {
      setError('Eşitlenemedi: ' + (e instanceof Error ? e.message : String(e)))
    }
    setBusy(false)
  }

  async function disconnect() {
    if (!confirm('Strava bağlantısı kesilsin mi? İçe aktarılan aktiviteler uygulamada kalır.')) return
    setBusy(true)
    try {
      await callStrava({ action: 'disconnect' })
      await load()
    } catch (e) {
      setError('Bağlantı kesilemedi: ' + (e instanceof Error ? e.message : String(e)))
    }
    setBusy(false)
  }

  const bounds = useMemo(() => zoneBounds(acts), [acts])
  const types = useMemo(() => {
    const m = new Map<string, number>()
    acts.forEach((a) => m.set(a.sport_type, (m.get(a.sport_type) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  }, [acts])

  const start = rangeStart(range)
  const rows = useMemo(
    () => acts.filter((a) => (sel === 'all' || a.sport_type === sel) && (!start || activityDate(a) >= start)),
    [acts, sel, start],
  )

  // Mesafeli tür: seçili türün çoğu aktivitesinde mesafe var.
  const hasDist = useMemo(() => {
    if (sel === 'all') return false
    const of = acts.filter((a) => a.sport_type === sel)
    return of.length > 0 && of.filter((a) => (a.distance_m ?? 0) > 0).length * 2 > of.length
  }, [acts, sel])
  const kind = PACE_TYPES.includes(sel) ? 'pace' : SPEED_TYPES.includes(sel) ? 'speed' : null

  const weekly = useMemo(() => {
    if (!rows.length) return []
    const first = start ? weekStart(start) : weekStart(activityDate(rows[rows.length - 1]))
    const m = new Map<string, number>()
    for (let w = first; w <= weekStart(todayStr()); w = addDays(w, 7)) m.set(w, 0)
    // İlk hafta tam olsun: aralık başlangıcından önceki, aynı haftadaki aktiviteler de sayılır.
    acts.filter((a) => (sel === 'all' || a.sport_type === sel) && activityDate(a) >= first).forEach((a) => {
      const k = weekStart(activityDate(a))
      m.set(k, (m.get(k) ?? 0) + (hasDist ? (a.distance_m ?? 0) / 1000 : (a.moving_time_s ?? 0) / 3600))
    })
    return [...m.entries()].map(([w, v]) => ({ w, v }))
  }, [acts, sel, rows, start, hasDist])

  const points = useMemo(() => {
    if (!kind) return []
    // t: tam zaman damgası; aynı gün iki aktivite üst üste binmesin.
    return rows
      .map((a) => ({ t: new Date(a.start_date_local).getTime(), v: kind === 'pace' ? paceOf(a) : kmhOf(a), name: a.name }))
      .filter((p): p is { t: number; v: number; name: string | null } => p.v != null && (kind === 'pace' ? p.v < 30 : true))
      .reverse()
  }, [rows, kind])
  const pointAxis = useMemo(
    () => (points.length ? axisOf(points.map((p) => p.v), kind === 'pace' ? [0.25, 0.5, 1] : [1, 2, 5]) : null),
    [points, kind],
  )

  // Nabız bölgeleri: kova sırası = bölge sırası; aktiviteler arası saniyeler toplanır. Verisi olmayanlar sayılmaz.
  const zoneData = useMemo(() => {
    const withZ = rows.filter((a) => a.hr_zones && a.hr_zones.length > 0)
    const secs = [0, 0, 0, 0, 0]
    withZ.forEach((a) => a.hr_zones!.slice(0, 5).forEach((b, i) => { secs[i] += b.time }))
    const total = secs.reduce((s, x) => s + x, 0)
    const latest = withZ[0]?.hr_zones ?? [] // rows en yeniden eskiye sıralı
    const items = secs.map((t, i) => {
      const b = latest[i]
      const range = b ? (b.max < 0 ? `${fmt(b.min, 0)}+` : `${fmt(b.min, 0)}–${fmt(b.max, 0)}`) : ''
      return { name: ZONE_NAMES[i], time: t, pct: total > 0 ? (t / total) * 100 : 0, range: range ? `${range} nabız` : '', color: `var(--zone-${i + 1})` }
    })
    return { items, total, count: withZ.length }
  }, [rows])
  // Nabzı olup bölgeleri henüz alınmamış aktiviteler (sunucu her eşitlemede en yeni 40'ını getirir; tarih sınırı yok).
  const zonePending = rows.filter((a) => a.avg_hr != null && a.hr_zones === null).length

  const totalDist = rows.reduce((s, a) => s + (a.distance_m ?? 0), 0)
  const totalTime = rows.reduce((s, a) => s + (a.moving_time_s ?? 0), 0)
  // Haftalık ortalama tam haftalar üzerinden (grafikteki haftalar, devam eden hafta hariç).
  // Devam eden (içinde bulunulan) hafta eksik olduğundan ortalamadan çıkarılır; tek haftalık veri varsa o kullanılır.
  const avgWeeks = weekly.length > 1 ? weekly.slice(0, -1) : weekly
  const weeklyAvg = avgWeeks.reduce((s, x) => s + x.v, 0) / (avgWeeks.length || 1)
  const withDist = rows.filter((a) => (a.distance_m ?? 0) >= 100 && (a.moving_time_s ?? 0) > 0)
  const avgPace =
    kind === 'pace' && withDist.length
      ? withDist.reduce((s, a) => s + (a.moving_time_s ?? 0), 0) / 60 / (withDist.reduce((s, a) => s + (a.distance_m ?? 0), 0) / 1000)
      : null

  const fmtW = (w: string) =>
    parseDate(w).toLocaleDateString('tr-TR', range === 'all' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })
  const fmtT = (t: number) =>
    new Date(t).toLocaleDateString('tr-TR', range === 'all' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })
  const unitY = hasDist ? 'km' : 'sa'

  function rate(a: Activity): string {
    const p = paceOf(a)
    if (!(a.distance_m && p)) return ''
    if (PACE_TYPES.includes(a.sport_type)) return `${fmtPace(p)} /km`
    if (SPEED_TYPES.includes(a.sport_type)) return `${fmt(kmhOf(a)!, 1)} km/sa`
    return ''
  }

  const retBox = ret && (
    <section className="card">
      <p className={ret.status === 'error' ? 'error' : ret.status === 'done' ? 'ok' : 'muted'}>{ret.text}</p>
      {ret.status !== 'working' && <button className="small" onClick={clearStravaReturn}>Tamam</button>}
    </section>
  )

  if (error && !status) {
    return (
      <>
        {retBox}
        <section className="card">
          <p className="error">{error}</p>
          <button onClick={load}>Tekrar dene</button>
        </section>
      </>
    )
  }
  if (!status) return <>{retBox}<p className="muted center">Yükleniyor…</p></>

  if (!status.connected && acts.length === 0) {
    return (
      <>
        {retBox}
        <section className="card">
          <h2>Spor</h2>
          <p className="muted">
            {guest ? 'Strava bağlantısı yalnızca site sahibinin hesabında kullanılabilir.' : 'Strava hesabını bağla: geçmiş aktivitelerin içe aktarılır, yeni aktiviteler kendiliğinden gelir.'}
          </p>
          {guest || ret?.status === 'working' ? null : stravaClientId ? (
            <button className="primary" onClick={() => { window.location.href = connectUrl() }}>Strava'yı bağla</button>
          ) : (
            <p className="error">VITE_STRAVA_CLIENT_ID tanımlı değil.</p>
          )}
        </section>
        <GymKarti acts={acts} />
      </>
    )
  }

  const liste = (
      <section className="card">
        <h2>Aktiviteler</h2>
        <details style={{ marginBottom: '.5rem' }}>
          <summary>Etiketler ne anlatıyor?</summary>
          <ul className="muted" style={{ fontSize: '.85rem', margin: '.25rem 0', paddingLeft: '1.1rem' }}>
            {TAG_HINTS.map(([l, h]) => <li key={l}><strong>{l}</strong>: {h}</li>)}
          </ul>
          <p className="muted" style={{ fontSize: '.85rem', margin: 0 }}>
            Noktalar o bölgede geçen sürenin payıdır (● %10+, ●● %30+, ●●● %60+); faydayı değil, zamanın nereye harcandığını gösterir. "tahmini": bölge verisi yok, ortalama nabızdan. Nabzı olmayan aktivitelerde yalnızca mesafe, yokuş ve türden çıkan etiketler görünür. Elektrikli bisiklette motor desteği yüzünden "Aerobik taban" verilmez.
          </p>
        </details>
        {genis && rows.length > 0 ? <AktiviteTablosu rows={rows.slice(0, shown)} bounds={bounds} /> : <ul className="aktiviteler">
          {rows.slice(0, shown).map((a, i) => {
            const t = trainingTags(a, bounds)
            const gun = activityDate(a)
            const km = (a.distance_m ?? 0) > 0
            const sure = a.moving_time_s ? fmtDuration(a.moving_time_s) : ''
            return (
              <li key={a.id}>
                {(i === 0 || activityDate(rows[i - 1]) !== gun) && <h3>{formatDate(gun)}</h3>}
                <div className="satir">
                  <span>{a.name ?? sportLabel(a.sport_type)}</span>
                  <strong>{km ? fmtKm(a.distance_m!) : sure}</strong>
                </div>
                <small className="muted">{[sportLabel(a.sport_type), km ? sure : '', rate(a), a.calories ? `${fmt(a.calories, 0)} kcal` : ''].filter(Boolean).join(' · ')}</small>
                {t.tags.length > 0 && (
                  <small style={{ color: 'var(--accent)' }}>
                    {t.tags.map((x) => x.dots ? `${x.label} ${'●'.repeat(x.dots)}` : x.label).join(' · ')}
                    {t.estimated && <span className="muted"> (tahmini)</span>}
                  </small>
                )}
              </li>
            )
          })}
          {rows.length === 0 && <li className="muted">Aktivite yok.</li>}
        </ul>}
        {rows.length > shown && <button onClick={() => setShown(shown + 30)}>Daha fazla</button>}
      </section>
  )

  return (
    <div className="spor genis">
      {retBox}
      {!status.connected && !guest ? (
        <section className="card">
          <p className="muted" style={{ marginTop: 0 }}>Strava bağlı değil; kayıtlı aktiviteler aşağıda. Yeniden bağlayınca yeni aktiviteler gelir.</p>
          {ret?.status === 'working' ? null : stravaClientId ? (
            <button className="primary" onClick={() => { window.location.href = connectUrl() }}>Strava'yı bağla</button>
          ) : (
            <p className="error">VITE_STRAVA_CLIENT_ID tanımlı değil.</p>
          )}
          {error && <p className="error">{error}</p>}
        </section>
      ) : null}

      <div className="spor-bas">
      {status.connected && (
      <div className="esitle">
        <span className="muted">Strava · {acts[0] ? `son aktivite ${new Date(acts[0].start_date_local).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}` : 'henüz aktivite yok'}<small className="alt">Yeni antrenmanlar kendiliğinden gelir.</small></span>
        <button className="small" disabled={busy} onClick={sync}>{busy ? 'Eşitleniyor…' : 'Eşitle'}</button>
        {info && <p className="ok">{info}</p>}
        {error && <p className="error">{error}</p>}
      </div>
      )}

      <div className="sekmeler" role="tablist" aria-label="Spor bölümleri">
        {SEKMELER.map(([id, ad]) => <button key={id} type="button" role="tab" aria-selected={sekme === id} onClick={() => setParams(id === 'harita' ? {} : { sekme: id }, { replace: true })}>{ad}</button>)}
      </div>
      </div>

      {sekme === 'bugun' && (
        <div className="spor-bugun">
          <NextWorkoutCard acts={acts} k={kosu} />
          {genis && <KosuTrendi acts={acts} k={kosu} />}
          <div><WeekCard acts={gymli} k={kosu} /><GymKarti acts={acts} />{genis && <SonAktiviteler acts={acts} />}</div>
        </div>
      )}
      {sekme === 'harita' && <VucutHaritasi acts={gymli} />}
      {sekme === 'gelisim' && <>
        <div className="spor-kosu">
          <KosuTrendi acts={acts} k={kosu} ayri={genis} />
          <div>
            {genis && <KosuAlismaKarti acts={acts} k={kosu} />}
            <RunCards acts={acts} k={kosu} />
            {!donus && <ReadinessCard acts={acts} agri={kosu.pain || kosu.run === 'stop'} />}
          </div>
        </div>
        <h2 className="arabaslik">Bütün sporlar</h2>
      </>}

      {(sekme === 'gelisim' || sekme === 'gecmis') && <>
        <div className="suzgec">
        <div className="ranges kay">
          <button className={sel === 'all' ? 'active' : ''} onClick={() => { setSel('all'); setShown(30) }}>Tümü</button>
          {types.map((t) => (
            <button key={t} className={sel === t ? 'active' : ''} onClick={() => { setSel(t); setShown(30) }}>{sportLabel(t)}</button>
          ))}
        </div>
        <div className="ranges donem">
          {RANGES.map((r) => (
            <button key={r.key} className={r.key === range ? 'active' : ''} onClick={() => { setRange(r.key); setShown(30) }}>{r.label}</button>
          ))}
        </div>
        </div>

        <div className={sekme === 'gelisim' ? 'spor-yuk' : 'spor-gecmis'}>
        {rows.length === 0 ? (
          <section className="card"><p className="muted center">Bu aralıkta aktivite yok.</p></section>
        ) : (
          <>
            {sekme === 'gelisim' && <div>
            <section className="card">
            <h2>Haftalık {hasDist ? 'mesafe (km)' : 'süre (saat)'}</h2>
            <div className="chart">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={weekly} syncId={genis ? 'hafta' : undefined} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="w" tickFormatter={fmtW} minTickGap={28} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} />
                  <YAxis tickFormatter={(v: number) => `${fmt(v, 0)} ${unitY}`} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} width={56} />
                  <Tooltip
                    cursor={{ fill: 'var(--accent-soft)' }}
                    content={({ active, payload }) => {
                      const p = payload?.[0]?.payload as { w: string; v: number } | undefined
                      if (!active || !p) return null
                      return (
                        <Ipucu baslik={`${formatDate(p.w)} haftası`}>
                          <div>{fmt(p.v, hasDist ? 1 : 2)} {unitY}</div>
                        </Ipucu>
                      )
                    }}
                  />
                  <Bar dataKey="v" radius={[4, 4, 0, 0]} isAnimationActive={false}
                    shape={(q: BarShapeProps) => <Rectangle {...q} fill="var(--chart-avg)" fillOpacity={q.index === weekly.length - 1 ? 1 : 0.5} />} />
                  <ReferenceLine y={weeklyAvg} stroke="var(--muted)" strokeDasharray="4 4" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="muted" style={{ margin: '.25rem 0 0', fontSize: '.8rem' }}>Dolu renkli sütun bu hafta, kesikli çizgi haftalık ortalama.</p>
            </section>

            {(zoneData.total > 0 || zonePending > 0) && (
              <section className="card nabiz">
                <h2>Nabız</h2>
                {zoneData.total > 0 && (
                  <div className="sekmeler kucuk" role="group" aria-label="Nabız gösterimi">
                    <button type="button" aria-pressed={nabizGor === 'toplam'} onClick={() => setNabizGor('toplam')}>Toplam</button>
                    <button type="button" aria-pressed={nabizGor === 'hafta'} onClick={() => setNabizGor('hafta')}>Haftalar</button>
                  </div>
                )}
                {nabizGor === 'hafta' && <IntensityChart rows={rows} fmtW={fmtW} haftalar={genis ? weekly.map((x) => x.w) : undefined} />}
                {zoneData.total > 0 && nabizGor === 'toplam' && (
                  <>
                    <div>
                      <div className="serit" aria-hidden="true">{zoneData.items.filter((z) => z.pct >= 0.5).map((z) => <i key={z.name} style={{ flexGrow: z.pct, background: z.color }} />)}</div>
                      <ul style={{ listStyle: 'none', margin: 0, padding: 0, flex: '1 1 220px', fontSize: '.9rem' }}>
                        {zoneData.items.map((z) => (
                          <li key={z.name} className="bolgesatir">
                            <i style={{ background: z.color }} />{z.name}<span className="muted">{fmtDuration(z.time)}</span><strong>%{fmt(z.pct, 0)}</strong>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}
                {zonePending > 0 && (
                  <p className="muted" style={{ margin: '.5rem 0 0', fontSize: '.85rem' }}>
                    {zonePending.toLocaleString('tr-TR')} aktivitenin nabız bölgeleri henüz alınmadı; "Eşitle" her seferinde en yeni 40 aktivitenin bölgelerini getirir; tamamlanana kadar tekrarla.
                  </p>
                )}
                {zoneData.total > 0 && (
                  <details>
                    <summary>Bölgeler ne demek?</summary>
                    <p className="muted" style={{ fontSize: '.85rem' }}>
                      {zoneData.items.filter((z) => z.range).map((z) => `${z.name.slice(0, 2)}: ${z.range}`).join(' · ')}. Düşük (Z1–Z2): rahat konuşabildiğin tempo. Eşik (Z3): kısa cümlelerle konuşabildiğin tempo. Yüksek (Z4–Z5): konuşamadığın tempo.
                      Dayanıklılıkta zamanın çoğunun (~%75–80) düşük yoğunlukta geçmesi önerilir (Seiler 2010; Stöggl &amp; Sperlich 2014).
                      Aralıktaki {rows.length.toLocaleString('tr-TR')} aktiviteden {zoneData.count.toLocaleString('tr-TR')} tanesinin nabız bölgesi var.
                    </p>
                  </details>
                )}
              </section>
            )}

            {kind && points.length > 0 && pointAxis && (
              <section className="card">
                <h2>{kind === 'pace' ? 'Tempo (dk/km)' : 'Ortalama hız (km/sa)'}</h2>
                <div className="chart">
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fmtT} stroke="var(--border)" tick={{ fill: 'var(--muted)' }} fontSize={12} />
                      <YAxis
                        domain={pointAxis.domain}
                        ticks={pointAxis.ticks}
                        reversed={kind === 'pace'}
                        allowDataOverflow
                        tickFormatter={(v: number) => (kind === 'pace' ? fmtPace(v) : fmt(v, 0))}
                        stroke="var(--border)" tick={{ fill: 'var(--muted)' }}
                        fontSize={12}
                        width={56}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          const p = payload?.[0]?.payload as { t: number; v: number; name: string | null } | undefined
                          if (!active || !p) return null
                          return (
                            <Ipucu baslik={`${formatDate(toDateStr(new Date(p.t)))}`}>
                              {p.name && <div>{p.name}</div>}
                              <div>{kind === 'pace' ? `${fmtPace(p.v)} /km` : `${fmt(p.v, 1)} km/sa`}</div>
                            </Ipucu>
                          )
                        }}
                      />
                      <Line dataKey="v" stroke="none" isAnimationActive={false}
                        dot={{ r: 3, fill: 'var(--chart-avg)', fillOpacity: 0.7, stroke: 'none' }}
                        activeDot={{ r: 5, fill: 'var(--chart-avg)', stroke: 'var(--card)', strokeWidth: 1.5 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            </div>}

            {sekme === 'gecmis' && <section className="card ozet"><dl className="olculer" style={{ margin: 0 }}>
              {hasDist && <div><dt>Mesafe</dt><dd className="sure">{fmtKm(totalDist)}</dd></div>}
              <div><dt>Süre</dt><dd className="sure">{fmtDuration(totalTime)}</dd></div>
              <div><dt>Aktivite</dt><dd className="sure">{rows.length.toLocaleString('tr-TR')}</dd></div>
              <div>
                <dt>Haftada</dt>
                <dd className="sure">{hasDist ? `${fmt(weeklyAvg, 1)} km` : fmtDuration(weeklyAvg * 3600)}</dd>
              </div>
              {avgPace != null && <div><dt>Tempo</dt><dd className="sure">{fmtPace(avgPace)}<i>/km</i></dd></div>}
            </dl></section>}
          </>
        )}
        {sekme === 'gelisim' && <LoadCard acts={acts} start={start} donus={donus} />}
        {sekme === 'gecmis' && liste}
        </div>
      </>}

      {sekme === 'gelisim' && <>
        {who && <WhoCard acts={acts} />}
        <label className="muted" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '.5rem', minHeight: 44, fontSize: '.85rem' }}>
          <input
            type="checkbox"
            checked={who}
            onChange={(e) => { setWho(e.target.checked); localStorage.setItem(WHO_KEY, e.target.checked ? '1' : '0') }}
          />
          Dünya Sağlık Örgütü haftalık hedefini göster
        </label>
      </>}

      {sekme === 'gecmis' && status.connected && (
        <p className="center">
          <button className="small danger" disabled={busy} onClick={disconnect}>Bağlantıyı kes</button>
        </p>
      )}
    </div>
  )
}
