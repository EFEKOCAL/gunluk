// Vücut hesapları (saf fonksiyonlar).

export const bmi = (kg: number, heightCm: number) => kg / (heightCm / 100) ** 2

export function bmiClass(b: number): string {
  if (b < 18.5) return 'Zayıf'
  if (b < 25) return 'Normal'
  if (b < 30) return 'Fazla kilolu'
  return 'Obez'
}

// ABD Donanması formülü (cm). Gerekli alan yoksa ya da çevre farkı geçersizse null.
function rawBodyFat(
  sex: 'erkek' | 'kadin' | null,
  height: number | null,
  waist: number | null,
  neck: number | null,
  hip: number | null,
): number | null {
  if (!sex || !height || waist == null || neck == null) return null
  if (sex === 'erkek') {
    if (waist <= neck) return null
    return 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(height)) - 450
  }
  if (hip == null || waist + hip <= neck) return null
  return 495 / (1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.221 * Math.log10(height)) - 450
}

export const leanMass = (kg: number, fatPct: number) => kg * (1 - fatPct / 100)

// Anlamsız sonuçlar (sonsuz, ≤0, ≥100) null döner.
export function bodyFat(
  sex: 'erkek' | 'kadin' | null,
  height: number | null,
  waist: number | null,
  neck: number | null,
  hip: number | null,
): number | null {
  const v = rawBodyFat(sex, height, waist, neck, hip)
  return v == null || !Number.isFinite(v) || v <= 0 || v >= 100 ? null : v
}
