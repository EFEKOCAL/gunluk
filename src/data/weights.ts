import { useQuery } from '@tanstack/react-query'
import { supabase, type Weight } from '../supabase'
import { addDays } from '../date'
import { fetchAllPages } from '../lib/fetchAll'

// Trend (computeTrend) için gereken pencere: TAU = 10 gün olduğundan 120 gün öncesinin etkisi e^-12 ≈ 6e-6 kg,
// yani pencere başındaki ilk değer trendi gözle görülür biçimde bozmaz. Daha eski kayıt çekmeye gerek yok.
export const TREND_WINDOW_DAYS = 120

export const WEIGHTS_KEY = ['weights'] as const

const toWeight = (r: { id: string; date: string; kg: unknown; note: string | null }): Weight => ({ id: r.id, date: r.date, kg: Number(r.kg), note: r.note })

// Seçili tarihten geriye 120 gün (tarih dahil); eskiden yeniye. Gün, Yemek ve Profil için.
export function useWeightWindow(date: string) {
  return useQuery({
    queryKey: [...WEIGHTS_KEY, 'window', date],
    queryFn: async () => {
      const { data, error } = await fetchAllPages<{ id: string; date: string; kg: unknown; note: string | null }>(() =>
        supabase
          .from('weights')
          .select('id,date,kg,note')
          .gte('date', addDays(date, -TREND_WINDOW_DAYS))
          .lte('date', date)
          .order('date', { ascending: true })
          .order('id', { ascending: true }),
      )
      if (error) throw new Error('Kilolar yüklenemedi: ' + error.message)
      return data.map(toWeight)
    },
  })
}

// Tüm geçmiş (Vücut › Kilo ve Ölçüler); eskiden yeniye.
export function useAllWeights() {
  return useQuery({
    queryKey: [...WEIGHTS_KEY, 'all'],
    queryFn: async () => {
      const { data, error } = await fetchAllPages<{ id: string; date: string; kg: unknown; note: string | null }>(() =>
        supabase.from('weights').select('id,date,kg,note').order('date', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Yüklenemedi: ' + error.message)
      return data.map(toWeight)
    },
  })
}
