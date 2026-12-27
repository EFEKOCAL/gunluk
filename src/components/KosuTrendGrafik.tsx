import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { addDays, parseDate } from '../date'
import { fmt } from '../format'
import type { KosuHaftasi } from '../sport'
import Ipucu from './Ipucu'

const SOL = 28 // eksen sayıları
const SAG = 6
const EKSEN = 22 // tarih satırı
const KUTU = 10
const KUTU_ARA = 3
const HEDEF = 3 // haftada koşu

const gunAy = (d: string) => parseDate(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })

// Sütun: o haftanın km'si. Çizgi: son 4 haftanın haftalık ortalaması (hacim). Altta 3 kutu: o hafta kaç gün koşuldu.
export default function KosuTrendGrafik({ data }: { data: KosuHaftasi[] }) {
  const kap = useRef<HTMLDivElement>(null)
  const [{ w, h }, setBoy] = useState({ w: 0, h: 0 })
  const [sec, setSec] = useState<number | null>(null)

  useEffect(() => {
    const el = kap.current!
    const o = new ResizeObserver(() => setBoy({ w: el.clientWidth, h: el.clientHeight }))
    o.observe(el)
    return () => o.disconnect()
  }, [])

  const n = data.length
  const adim = (w - SOL - SAG) / n
  const x = (i: number) => SOL + (i + 0.5) * adim
  const kutuUst = h - EKSEN - HEDEF * (KUTU + KUTU_ARA)
  const taban = kutuUst - 8
  const ust = 14

  const enCok = Math.max(1, ...data.map((r) => Math.max(r.km, r.hacim)))
  const basamak = [1, 2, 5, 10, 20, 50].find((b) => enCok / b <= 4) ?? 100
  const kat = Math.ceil(enCok / basamak)
  const y = (v: number) => taban - (v / (kat * basamak)) * (taban - ust)
  const kalin = Math.min(24, adim * 0.62)

  const bul = (e: PointerEvent) => {
    const px = e.clientX - kap.current!.getBoundingClientRect().left
    setSec(Math.max(0, Math.min(n - 1, Math.floor((px - SOL) / adim))))
  }
  const s = sec == null ? null : data[sec]
  const son = data[n - 1]

  return (
    <div className="kosu-grafik">
      <div ref={kap} className="kosu-tuval" onPointerMove={bul} onPointerDown={bul} onPointerLeave={() => setSec(null)}>
        {w > 0 && h > 0 && (
          <svg width={w} height={h} role="img" aria-label={`Haftalık hacim ${fmt(son.hacim, 1)} km. Son ${n} haftada koşulan gün: ${data.map((r) => r.gun).join(', ')}.`}>
            {Array.from({ length: kat + 1 }, (_, k) => k * basamak).map((v) => (
              <g key={v}>
                <line x1={SOL} x2={w - SAG} y1={y(v)} y2={y(v)} className="kilavuz" />
                <text x={SOL - 8} y={y(v) + 4} textAnchor="end">{v}</text>
              </g>
            ))}
            {data.map((r, i) => {
              const sol = x(i) - kalin / 2
              const u = y(r.km)
              const k = Math.min(4, taban - u)
              return (
                <g key={r.hafta}>
                  {r.km > 0 && <path className={i === sec ? 'kosu-cubuk secili' : 'kosu-cubuk'} d={`M${sol} ${taban}V${u + k}Q${sol} ${u} ${sol + k} ${u}H${sol + kalin - k}Q${sol + kalin} ${u} ${sol + kalin} ${u + k}V${taban}Z`} />}
                  {Array.from({ length: HEDEF }, (_, j) => (
                    <rect key={j} className={j < r.gun ? 'kosu-kutu dolu' : 'kosu-kutu'} x={x(i) - KUTU / 2} y={h - EKSEN - (j + 1) * (KUTU + KUTU_ARA)} width={KUTU} height={KUTU} rx={2.5} />
                  ))}
                  {(n - 1 - i) % 4 === 0 && <text x={i === n - 1 ? w - SAG : x(i)} y={h - 4} textAnchor={i === n - 1 ? 'end' : 'middle'}>{i === n - 1 ? 'Bu hafta' : gunAy(r.hafta)}</text>}
                </g>
              )
            })}
            <path d={data.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r.hacim).toFixed(1)}`).join('')} className="kosu-cizgi" />
            <circle cx={x(sec ?? n - 1)} cy={y((s ?? son).hacim)} r={5} className="kosu-nokta" />
          </svg>
        )}
        {s && (
          <div className="kosu-ipucu" style={x(sec!) < w / 2 ? { left: x(sec!) + kalin / 2 + 8 } : { right: w - x(sec!) + kalin / 2 + 8 }}>
            <Ipucu baslik={`${gunAy(s.hafta)} – ${gunAy(addDays(s.hafta, 6))}`}>
              <div>{s.kosular.length ? `${s.kosular.length} koşu, ${fmt(s.km, 1)} km` : 'Koşu yok'}</div>
              {s.kosular.length > 1 && <div className="muted">{s.kosular.map((k) => fmt(k, 1)).join(' + ')}</div>}
              <div>Hacim {fmt(s.hacim, 1)} km/hafta</div>
            </Ipucu>
          </div>
        )}
      </div>
    </div>
  )
}
