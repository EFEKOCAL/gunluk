import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../supabase'
import { fetchAllPages } from '../lib/fetchAll'

export const COURSE_PLANS_KEY = ['course_plans'] as const

// Dersin sınav tarihi ve hedef saati (course_key: studyMemory.courseKey).
export type CoursePlan = { course_key: string; exam_date: string | null; target_hours: number | null }

export function useCoursePlans() {
  return useQuery({
    queryKey: COURSE_PLANS_KEY,
    queryFn: async (): Promise<Map<string, CoursePlan>> => {
      const { data, error } = await fetchAllPages<Record<string, unknown>>(() =>
        supabase.from('course_plans').select('course_key,exam_date,target_hours').order('course_key', { ascending: true }),
      )
      if (error) throw new Error('Ders planı yüklenemedi: ' + error.message)
      return new Map(
        data.map((r) => [
          String(r.course_key),
          { course_key: String(r.course_key), exam_date: (r.exam_date as string | null) ?? null, target_hours: r.target_hours == null ? null : Number(r.target_hours) },
        ]),
      )
    },
  })
}

function useWrite<V>(fn: (v: V) => PromiseLike<{ error: { message: string } | null }>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const { error } = await fn(v)
      if (error) throw new Error(error.message)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: COURSE_PLANS_KEY }),
  })
}

export const useSaveCoursePlan = () =>
  useWrite((v: CoursePlan) =>
    supabase.from('course_plans').upsert({ ...v, updated_at: new Date().toISOString() }, { onConflict: 'user_id,course_key' }),
  )
export const useDeleteCoursePlan = () => useWrite((courseKey: string) => supabase.from('course_plans').delete().eq('course_key', courseKey))
