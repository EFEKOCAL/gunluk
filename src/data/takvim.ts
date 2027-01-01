import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { fetchAllPages } from '../lib/fetchAll'
import { HABITS_KEY } from './habits'
import type { Reminder } from '../habits'

const TAKVIM_KEY = ['calendar_events'] as const

// Takvimdeki türler; renkleri pages/takvim.css'te (.tur-…). Formda sorulmaz (kullanıcı 31 Ara 2026: kalıba sokuyor): yeni etkinlik 'kisisel' olur, sınav türleri kayıtla gelir.
export const TURLER = { sinav: 'Sınav', butunleme: 'Bütünleme', kisisel: 'Etkinlik' } as const
export type Tur = keyof typeof TURLER

// Saatler "HH:MM"; başlangıç yoksa bütün gün. off: girilmeyecek / iptal, soluk gösterilir.
export type Etkinlik = {
  id: string; date: string; start_time: string | null; end_time: string | null
  title: string; kind: Tur; place: string | null; note: string | null; off: boolean
}

const saat = (v: unknown) => (v ? String(v).slice(0, 5) : null)

export function useEtkinlikler() {
  return useQuery({
    queryKey: TAKVIM_KEY,
    // tabloYok: calendar_events veritabanına henüz eklenmemişse takvim yine açılır (notlar ve ders planı görünür).
    queryFn: async (): Promise<{ liste: Etkinlik[]; tabloYok: boolean }> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('calendar_events').select('id,date,start_time,end_time,title,kind,place,note,off').order('date', { ascending: true }).order('id', { ascending: true }),
      )
      if (error && ['PGRST205', '42P01'].includes((error as { code?: string }).code ?? '')) return { liste: [], tabloYok: true }
      if (error) throw new Error('Takvim yüklenemedi: ' + error.message)
      return {
        tabloYok: false,
        liste: data.map((r) => ({
          id: String(r.id), date: String(r.date), start_time: saat(r.start_time), end_time: saat(r.end_time), title: String(r.title),
          kind: String(r.kind) in TURLER ? (r.kind as Tur) : 'kisisel', place: (r.place as string | null) ?? null, note: (r.note as string | null) ?? null, off: Boolean(r.off),
        })),
      }
    },
  })
}

// Gün sayfasında yazılan notların hepsi (HABITS_KEY + 'reminders' öneki: not eklenince ya da tiklenince yenilenir).
export function useTumNotlar() {
  return useQuery({
    queryKey: [...HABITS_KEY, 'reminders', 'takvim'],
    queryFn: async (): Promise<Reminder[]> => {
      const { data, error } = await fetchAllPages<Reminder>(() =>
        supabase.from('reminders').select('id,date,text,done_at,created_at').order('date', { ascending: true }).order('id', { ascending: true }),
      )
      if (error) throw new Error('Notlar yüklenemedi: ' + error.message)
      return data
    },
  })
}

function useYaz<V>(fn: (v: V) => PromiseLike<{ error: { message: string } | null }>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const { error } = await fn(v)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: TAKVIM_KEY }),
  })
}
export const useSaveEtkinlik = () => useYaz((e: Etkinlik) => supabase.from('calendar_events').upsert(e, { onConflict: 'id' }))
export const useDeleteEtkinlik = () => useYaz((id: string) => supabase.from('calendar_events').delete().eq('id', id))
