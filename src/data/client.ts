import { QueryClient } from '@tanstack/react-query'

// Paylaşılan önbellek: veriler 60 sn taze sayılır; sekmeler arası geçişte yeniden indirilmez.
// Anahtar önekleri: profile, weights, foods, usage, intake, strava, day. Yazma sonrası ilgili önek invalidate edilir.
export const queryClient = new QueryClient({
  // networkMode 'always': tarayıcı çevrimdışıyken de sorgular çalışır (offline.ts yerel aynadan yanıt verir).
  defaultOptions: {
    queries: { staleTime: 60_000, refetchOnWindowFocus: true, retry: 1, networkMode: 'always' },
    mutations: { networkMode: 'always' },
  },
})
