import { supabase } from './supabase'

export type Profile = {
  height_cm: number | null
  birth_date: string | null
  sex: 'erkek' | 'kadin' | null
  goal_kg: number | null
  measure_weekday: number // 1 = Pazartesi … 7 = Pazar
  activity_level: number | null // 1-4
  target_rate: number | null // kg/hafta, eksi = verme
  kcal_target: number | null
  protein_target: number | null
}

const num = (x: unknown) => (x == null ? null : Number(x))

// Profil yoksa profile null döner (hata değil).
export async function loadProfile(): Promise<{ profile: Profile | null; error: string }> {
  const { data, error } = await supabase
    .from('profiles')
    .select('height_cm,birth_date,sex,goal_kg,measure_weekday,activity_level,target_rate,kcal_target,protein_target')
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
      target_rate: num(data.target_rate),
      kcal_target: num(data.kcal_target),
      protein_target: num(data.protein_target),
    },
    error: '',
  }
}
