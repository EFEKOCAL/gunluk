// Bir gym seansının özeti: "Squat 60 kg · RPE 7,5"; satıra dokununca setler açılır.
import { doluSetler, hareketOzeti, rpeYaz, type Hareket } from '../gym'

export default function GymOzet({ hareketler }: { hareketler: Hareket[] }) {
  return (
    <div className="gym-ozet">
      {hareketler.filter((x) => doluSetler(x).length).map((x) => (
        <details key={x.ad}>
          <summary><span>{x.ad}</span><span className="muted">{hareketOzeti(x)}</span></summary>
          <ol>
            {doluSetler(x).map((s, i) => (
              <li key={i}><span className="muted">{i + 1}. set</span><span>{s.kg ? `${s.kg.toLocaleString('tr-TR')} kg × ` : ''}{s.tekrar} {x.sn ? 'sn' : 'tekrar'}</span><span className="muted">{s.rpe != null ? `RPE ${rpeYaz(s.rpe)}` : ''}</span></li>
            ))}
          </ol>
        </details>
      ))}
    </div>
  )
}
