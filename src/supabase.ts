import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = Boolean(url && key)

// Ayar yoksa istemci yine oluşur (uygulama hata ekranı gösterir).
export const supabase = createClient(url || 'http://localhost', key || 'yok')

export type Weight = { id: string; date: string; kg: number; note: string | null }
