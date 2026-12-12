import { useQuery } from '@tanstack/react-query'
import { loadProfile } from '../profile'

export const PROFILE_KEY = ['profile'] as const

// Profil yoksa data null (hata değil).
export function useProfile() {
  return useQuery({
    queryKey: PROFILE_KEY,
    queryFn: async () => {
      const r = await loadProfile()
      if (r.error) throw new Error(r.error)
      return r.profile
    },
  })
}
