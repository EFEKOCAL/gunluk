import { hasLocalData, useOrnek } from '../data/local'
import { activeBlock, focusCourses } from '../data/plan'
import { ornegeGec } from '../data/ornek'

// Misafirin üst çubuğu: örnek verilerle geziyorsa kendi kaydına, hiç kaydı yoksa örneklere geçiş.
export default function OrnekBandi({ yol }: { yol: string }) {
  const ornek = useOrnek()
  if (yol === '/calisma/odak' || yol === '/profil') return null // Odak ekranı kaplar; Profil'de aynı düğme kartın içinde
  if (ornek) return (
    <div className="ornek-bandi">
      <span>Örnek verilerle geziyorsun.</span>
      <button type="button" className="linkbtn" onClick={() => ornegeGec(false)}>Kendi kaydıma başla</button>
    </div>
  )
  if (yol !== '/' || hasLocalData() || activeBlock() != null || focusCourses().length > 0) return null
  return (
    <div className="ornek-bandi">
      <span>Henüz kaydın yok.</span>
      <button type="button" className="linkbtn" onClick={() => ornegeGec(true)}>Örnek verileri göster</button>
    </div>
  )
}
