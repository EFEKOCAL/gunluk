import { useQuery } from '@tanstack/react-query'
import { fetchStravaStatus } from '../strava'

export const STRAVA_KEY = ['strava', 'status'] as const

// Strava bağlı mı (strava_status RPC).
export function useStravaStatus() {
  return useQuery({ queryKey: STRAVA_KEY, queryFn: fetchStravaStatus })
}
