// Feeding log: pure helpers (tested in feeding.test.ts) plus the few database calls
// shared by the Overview quick log and the Diet & meds calendar.
import dayjs from 'dayjs'
import { supabase } from './supabase'
import type { CareItem, FeedingLog, Intake, Meal } from './types'
import { unwrap } from './useAsync'

/** The meals with a slot in the daily plan, in order. */
export const MAIN_MEALS = ['am', 'afternoon', 'pm', 'late'] as const satisfies readonly Meal[]
/** Everything the day editor shows. */
export const DAY_MEALS: Meal[] = [...MAIN_MEALS, 'snack']

export type Draft = Pick<FeedingLog, 'intake' | 'amount_eaten' | 'substitution' | 'notes'>
export const emptyDraft = (): Draft => ({ intake: null, amount_eaten: '', substitution: '', notes: '' })

/** The meal most likely being logged at a given hour (local time). */
export function mealForHour(hour: number): (typeof MAIN_MEALS)[number] {
  if (hour < 4) return 'late' // still last night's late feeding
  if (hour < 11) return 'am'
  if (hour < 16) return 'afternoon'
  if (hour < 20) return 'pm'
  return 'late'
}

/** Plan text for each meal, from the active feeding items on the care plan. */
export function planByMeal(items: Pick<CareItem, 'category' | 'status' | 'timing' | 'amount' | 'instructions'>[]) {
  const out: Partial<Record<Meal, string>> = {}
  for (const i of items) {
    if (i.category !== 'feeding' || i.status !== 'active') continue
    if (!(MAIN_MEALS as readonly string[]).includes(i.timing)) continue
    out[i.timing as Meal] = [i.amount, i.instructions].filter(Boolean).join(' · ')
  }
  return out
}

const clean = (s: string | null | undefined) => {
  const t = (s ?? '').trim()
  return t ? t.slice(0, 2000) : null
}

const isFilled = (d: Draft) => Boolean(d.intake || clean(d.amount_eaten) || clean(d.substitution) || clean(d.notes))

/**
 * What saving the day editor should do: rows to upsert (anything filled in) and
 * meals to delete (previously logged, now cleared).
 */
export function dayChanges(logDate: string, drafts: Partial<Record<Meal, Draft>>, existing: Pick<FeedingLog, 'meal'>[]) {
  const upserts: Omit<FeedingLog, 'id' | 'logged_by_email' | 'updated_at'>[] = []
  const deletes: Meal[] = []
  for (const [meal, d] of Object.entries(drafts) as [Meal, Draft][]) {
    if (isFilled(d)) {
      upserts.push({
        log_date: logDate,
        meal,
        intake: d.intake,
        amount_eaten: clean(d.amount_eaten),
        substitution: clean(d.substitution),
        notes: clean(d.notes),
      })
    } else if (existing.some((e) => e.meal === meal)) {
      deletes.push(meal)
    }
  }
  return { upserts, deletes }
}

/** Group logs by date (YYYY-MM-DD). */
export function groupByDate(logs: FeedingLog[]) {
  const m = new Map<string, FeedingLog[]>()
  for (const l of logs) m.set(l.log_date, [...(m.get(l.log_date) ?? []), l])
  return m
}

// ---- Database calls -------------------------------------------------------

export async function fetchFeedingLogs(from: string, to: string) {
  return unwrap(
    await supabase.from('feeding_logs').select('*').gte('log_date', from).lte('log_date', to).order('log_date', { ascending: false }),
  ) as FeedingLog[]
}

export async function saveDay(logDate: string, drafts: Partial<Record<Meal, Draft>>, existing: FeedingLog[]) {
  const { upserts, deletes } = dayChanges(logDate, drafts, existing)
  if (upserts.length) unwrap(await supabase.from('feeding_logs').upsert(upserts, { onConflict: 'log_date,meal' }))
  if (deletes.length) unwrap(await supabase.from('feeding_logs').delete().eq('log_date', logDate).in('meal', deletes))
}

/**
 * One-tap intake for a meal. Keeps any notes already logged for it; `null`
 * clears the intake (and removes the entry if nothing else was logged).
 */
export async function setMealIntake(logDate: string, meal: Meal, intake: Intake | null, existing?: FeedingLog) {
  const draft: Draft = existing ? { ...existing, intake } : { ...emptyDraft(), intake }
  await saveDay(logDate, { [meal]: draft }, existing ? [existing] : [])
}

export const todayKey = () => dayjs().format('YYYY-MM-DD')
