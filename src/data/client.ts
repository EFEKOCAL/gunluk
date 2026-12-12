import { QueryClient } from '@tanstack/react-query'

// Paylaşılan önbellek: veriler 60 sn taze sayılır; sekmeler arası geçişte yeniden indirilmez.
// Anahtar önekleri: profile, weights, foods, usage, intake, strava, day. Yazma sonrası ilgili önek invalidate edilir.
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: true, retry: 1 } },
})
