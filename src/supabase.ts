import { createClient } from '@supabase/supabase-js'
import { createLocalClient, isGuest } from './data/local'
import { createOfflineClient } from './data/offline'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = Boolean(url && key)

// Ayar yoksa istemci yine oluşur (uygulama hata ekranı gösterir).
// Ağ hatasında kütüphane ~7 sn yeniden dener; bunu offline.ts karşıladığından (yerel ayna + giden kutusu) kapalı.
const real = createClient(url || 'http://localhost', key || 'yok', { db: { retry: false } })
const local = createLocalClient(real)
const offline = createOfflineClient(real, url || 'http://localhost', key || 'yok')

// Misafir modunda from/rpc/functions cihazdaki yerel katmana gider; auth her zaman gerçek istemcidedir.
export const supabase = new Proxy(real, {
  get(target, prop) {
    if (isGuest() && (prop === 'from' || prop === 'rpc' || prop === 'functions')) return local[prop]
    // Giriş yapmış kullanıcı: çevrimdışı katman (ağ yoksa yerel ayna + giden kutusu, JWT süresi dolunca yenileme).
    if (prop === 'from' || prop === 'rpc') return offline[prop]
    const v = Reflect.get(target, prop)
    return typeof v === 'function' ? v.bind(target) : v
  },
})

export type Weight = { id: string; date: string; kg: number; note: string | null }

export type Portion = { ad: string; g: number }

// user_id null = herkese açık yaklaşık besin. Değerler 100 g (ml) başına.
export type Food = {
  id: string
  user_id: string | null
  name: string
  unit: 'g' | 'ml'
  kcal: number
  protein: number
  carb: number
  fat: number
  fiber: number | null // null = bilinmiyor
  portions: Portion[]
  approx: boolean
  source: string | null
}

// Değerler kayıt anında kopyalanmıştır (besin sonradan değişse de değişmez).
export type MealEntry = {
  id: string
  date: string
  meal: number // öğün numarası, 1-20
  food_id: string | null
  name: string
  amount: number | null
  unit_label: string | null
  grams: number | null
  kcal: number
  protein: number
  carb: number
  fat: number
  fiber: number | null // null = bilinmiyor
  approx: boolean
}

export type Measurement = {
  id: string
  date: string
  waist_cm: number | null
  neck_cm: number | null
  hip_cm: number | null
  chest_cm: number | null
  arm_cm: number | null
  thigh_cm: number | null
  note: string | null
}
