import { useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import { formatDate, parseDate } from '../date'
import { fmt } from '../format'
import type { TrendDay } from '../sport'
import Ipucu from './Ipucu'

const SOL = 26 // eksen sayıları
const SAG = 10
const EKSEN = 22 // tarih satırı
const ARA = 34 // iki bölüm arası (alt bölümün başlığı burada)

const gunAy = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

// Üstte alışılmış mesafe, altta koşular; aynı tarih ekseni, ayrı ölçek.
// Tek eksende 20 km'lik bir koşu 4–6 km arasındaki çizgiyi dümdüz gösteriyordu.
export default function KosuTrendGrafik({ data }: { data: TrendDay[] }) {
  const kap = useRef<HTMLDivElement>(null)
  const [{ w, h }, setBoy] = useState({ w: 0, h: 0 })
  const [sec, setSec] = useState<number | null>(null)
  const renk = useId()

  useEffect(() => {
    const el = kap.current!
    const o = new ResizeObserver(() => setBoy({ w: el.clientWidth, h: el.clientHeight }))
    o.observe(el)
    return () => o.disconnect()
  }, [])

  const n = data.length
  const adim = (w - SOL - SAG) / n
  const x = (i: number) => SOL + (i + 0.5) * adim

  // Koşular: sıfırdan başlayan ince çubuklar
  const altBoy = Math.max(56, Math.min(110, h * 0.28))
  const taban = h - EKSEN
  const enUzun = Math.max(...data.map((r) => r.km ?? 0))
  const yKm = (v: number) => taban - (v / enUzun) * altBoy
  const kalin = Math.max(3, Math.min(10, adim * 0.62))
  const kosular = data.flatMap((r, i) => (r.km == null ? [] : [{ i, km: r.km }]))
  const son = kosular[kosular.length - 1]
  const uzun = kosular.find((r) => r.km === enUzun)
  // En uzun ve son koşu yazılır; üst üste binecekse yalnızca en uzunu.
  const yazili = [uzun, son].filter((r, j, l) => r && (j === 0 || Math.abs(x(r.i) - x(l[0]!.i)) > 28)) as typeof kosular

  // Alışılmış mesafe: kendi ölçeğinde, değişimi görünsün
  const ust = 10
  const ustTaban = taban - altBoy - ARA
  const hs = data.flatMap((r) => (r.habit == null ? [] : [r.habit]))
  const enAz = Math.max(0, Math.floor(Math.min(...hs) - 0.2))
  const fark = Math.max(...hs) + 0.2 - enAz
  const basamak = [1, 2, 5, 10].find((b) => fark / b <= 4) ?? 20
  const kat = Math.max(2, Math.ceil(fark / basamak))
  const cizgiler = Array.from({ length: kat + 1 }, (_, k) => enAz + k * basamak)
  const y = (v: number) => ustTaban - ((v - enAz) / (kat * basamak)) * (ustTaban - ust)

  // Kesintisiz parçalar ve aralar
  const parcalar: number[][] = []
  const aralar: [number, number][] = []
  data.forEach((r, i) => {
    const yeni = i === 0 || (r.habit == null) !== (data[i - 1].habit == null)
    if (r.habit != null) { if (yeni) parcalar.push([i]); else parcalar[parcalar.length - 1].push(i) }
    else if (yeni) aralar.push([i, i])
    else aralar[aralar.length - 1][1] = i
  })
  const yol = (p: number[]) => p.map((i, j) => `${j ? 'L' : 'M'}${x(i).toFixed(1)} ${y(data[i].habit!).toFixed(1)}`).join('')
  const araGun = ([a, b]: [number, number]) => {
    const once = kosular.filter((r) => r.i < a).pop()?.i ?? a
    return (kosular.find((r) => r.i > b)?.i ?? n - 1) - once
  }

  // Tarihler ayın 1'i ve 15'i; kısa dönemde ilk ve son gün
  let tarih = data.flatMap((r, i) => (/-(01|15)$/.test(r.d) && x(i) > SOL + 18 && x(i) < w - SAG - 18 ? [i] : []))
  if (tarih.length < 2) tarih = [0, n - 1]

  function bul(e: PointerEvent) {
    const px = e.clientX - kap.current!.getBoundingClientRect().left
    const yakin = kosular.reduce<number | null>((en, r) => (Math.abs(x(r.i) - px) < 12 && (en == null || Math.abs(x(r.i) - px) < Math.abs(x(en) - px)) ? r.i : en), null)
    setSec(yakin ?? Math.max(0, Math.min(n - 1, Math.floor((px - SOL) / adim))))
  }

  const bitis = data[n - 1]
  const s = sec == null ? null : data[sec]
  return (
    <div className="kosu-grafik">
      <div ref={kap} className="kosu-tuval" onPointerMove={bul} onPointerDown={bul} onPointerLeave={() => setSec(null)}>
        {w > 0 && h > 0 && (
          <svg width={w} height={h} role="img" aria-label={`Son ${n} gün: ${kosular.length} koşu, en uzunu ${fmt(enUzun, 1)} km.${bitis.habit != null ? ` Alıştığın mesafe şimdi ${fmt(bitis.habit, 1)} km.` : ''}`}>
            <defs>
              <linearGradient id={renk} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--chart-avg)" stopOpacity=".28" />
                <stop offset="1" stopColor="var(--chart-avg)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {cizgiler.map((v) => (
              <g key={v}>
                <line x1={SOL} x2={w - SAG} y1={y(v)} y2={y(v)} className="kilavuz" />
                <text x={SOL - 8} y={y(v) + 4} textAnchor="end">{v}</text>
              </g>
            ))}
            {aralar.map((a) => {
              const gen = (a[1] - a[0] + 1) * adim
              return gen > 64 && <text key={a[0]} x={x(a[0]) - adim / 2 + gen / 2} y={ustTaban - 10} textAnchor="middle">{araGun(a)} gün ara</text>
            })}
            {parcalar.map((p) => (
              <g key={p[0]}>
                <path d={`${yol(p)}L${x(p[p.length - 1])} ${ustTaban}L${x(p[0])} ${ustTaban}Z`} fill={`url(#${renk})`} />
                <path d={yol(p)} className="kosu-cizgi" />
              </g>
            ))}

            <text x={SOL} y={ustTaban + 21}>Koşuların</text>
            <line x1={SOL} x2={w - SAG} y1={taban} y2={taban} className="kilavuz" />
            {sec != null && <line x1={x(sec)} x2={x(sec)} y1={ust} y2={taban} className="imlec" />}
            {kosular.map((r) => {
              const u = yKm(r.km)
              const sol = x(r.i) - kalin / 2
              const k = Math.min(kalin / 2, 4, taban - u)
              return <path key={r.i} className={r.i === sec ? 'kosu-cubuk secili' : 'kosu-cubuk'} d={`M${sol} ${taban}V${u + k}Q${sol} ${u} ${sol + k} ${u}H${sol + kalin - k}Q${sol + kalin} ${u} ${sol + kalin} ${u + k}V${taban}Z`} />
            })}
            {yazili.map((r) => <text key={r.i} className="deger-yazi" x={Math.min(x(r.i), w - 12)} y={yKm(r.km) - 6} textAnchor="middle">{fmt(r.km, r.km < 10 ? 1 : 0)}</text>)}
            {tarih.map((i) => <text key={i} x={x(i)} y={h - 4} textAnchor={tarih.length === 2 && i === 0 ? 'start' : tarih.length === 2 && i === n - 1 ? 'end' : 'middle'}>{gunAy(data[i].d)}</text>)}

            {bitis.habit != null && <circle cx={x(n - 1)} cy={y(bitis.habit)} r={5} className="kosu-nokta" />}
            {s?.habit != null && <circle cx={x(sec!)} cy={y(s.habit)} r={5} className="kosu-nokta" />}
          </svg>
        )}
        {s && (
          <div className="kosu-ipucu" style={x(sec!) < w / 2 ? { left: x(sec!) + 12 } : { right: w - x(sec!) + 12 }}>
            <Ipucu baslik={formatDate(s.d)}>
              {s.km != null && <div>Koşu {fmt(s.km, 1)} km</div>}
              {s.habit != null ? <div>Alıştığın mesafe {fmt(s.habit, 1)} km</div> : <div>Koşuya ara</div>}
            </Ipucu>
          </div>
        )}
      </div>
    </div>
  )
}
