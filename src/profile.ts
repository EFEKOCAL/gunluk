import { supabase } from './supabase'

export type Profile = {
  height_cm: number | null
  birth_date: string | null
  sex: 'erkek' | 'kadin' | null
  goal_kg: number | null
  measure_weekday: number // 1 = Pazartesi … 7 = Pazar
  activity_level: number | null // 1-4
  pace_pct: number | null // haftalık hız, vücut ağırlığının %'si; null = önerilen
  kcal_target: number | null
  protein_target: number | null
  break_until: string | null // diyet molası: bu tarihe (dahil) kadar koruma kalorisi
}

const num = (x: unknown) => (x == null ? null : Number(x))

// Profil yoksa profile null döner (hata değil).
export async function loadProfile(): Promise<{ profile: Profile | null; error: string }> {
  const { data, error } = await supabase
    .from('profiles')
    .select('height_cm,birth_date,sex,goal_kg,measure_weekday,activity_level,pace_pct,kcal_target,protein_target,break_until')
    .maybeSingle()
  if (error) return { profile: null, error: 'Profil yüklenemedi: ' + error.message }
  if (!data) return { profile: null, error: '' }
  return {
    profile: {
      height_cm: num(data.height_cm),
      birth_date: data.birth_date,
      sex: data.sex,
      goal_kg: num(data.goal_kg),
      measure_weekday: Number(data.measure_weekday),
      activity_level: num(data.activity_level),
      pace_pct: num(data.pace_pct),
      kcal_target: num(data.kcal_target),
      protein_target: num(data.protein_target),
      break_until: data.break_until ?? null,
    },
    error: '',
  }
}
