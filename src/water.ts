// Günlük su hedefi (yalnızca İÇECEKTEN gelen su; yiyecekteki su, spor ve terleme hesaba katılmaz). React yok.
import { effectiveWeight } from './nutrition'

export type WaterSex = 'erkek' | 'kadin' | null

// EFSA (2010) ile IOM (2005) içecek payları arası bant [alt, üst], mL.
const BAND: Record<'erkek' | 'kadin' | 'belirsiz', [number, number]> = { erkek: [2000, 3000], kadin: [1600, 2200], belirsiz: [1800, 2500] }
const FLOOR = { erkek: 1750, kadin: 1400, belirsiz: 1500 }

export type WaterTarget = { target: number; min: number; max: number } // mL

export function waterTarget(kg: number, heightCm: number | null, sex: WaterSex): WaterTarget {
  const key = sex ?? 'belirsiz'
  // Etkin kilo: BKİ > 25 ise fazla kilonun yalnızca üçte biri sayılır.
  const w = effectiveWeight(kg, heightCm).kg
  const [lo, hi] = BAND[key]
  const min = Math.min(hi, Math.round(Math.max(FLOOR[key], 22 * w)))
  const target = Math.round(Math.min(hi, Math.max(lo, 28 * w)) / 50) * 50
  return { target, min, max: hi }
}

export const WATER_NOTE = 'İçecekten gelen su. EFSA (2010) yetişkin toplam su için erkekte 2,5 L, kadında 2,0 L öneriyor; yaklaşık %20–30\'u yiyeceklerden gelir. Hedef kilona göre (28 mL/kg) bu aralıkta ayarlanır; sıcak havada ve sporda daha fazlası gerekir.'
