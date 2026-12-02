import dayjs from 'dayjs'
import type { CareItem, CareTiming } from './types'

export type Slot = 'am' | 'afternoon' | 'pm' | 'late' | 'as_needed'

/** Which slots of the day an item shows up in on the daily schedule. */
export function slotsFor(timing: CareTiming): Slot[] {
  switch (timing) {
    case 'am':
      return ['am']
    case 'afternoon':
      return ['afternoon']
    case 'pm':
      return ['pm']
    case 'late':
      return ['late']
    case 'am_pm':
      return ['am', 'pm']
    case 'three_times':
      return ['am', 'afternoon', 'pm']
    case 'daily':
      return ['am']
    case 'as_needed':
    case 'situational':
      return ['as_needed']
    case 'interval':
      return []
  }
}

export function nextDue(item: Pick<CareItem, 'last_given' | 'interval_days'>) {
  if (!item.last_given || !item.interval_days) return null
  return dayjs(item.last_given).add(item.interval_days, 'day')
}

export const FIELD_LABELS: Record<string, string> = {
  name: 'name',
  amount: 'amount',
  timing: 'timing',
  interval_days: 'interval',
  last_given: 'last given',
  purpose: 'purpose',
  instructions: 'instructions',
  status: 'status',
  started_on: 'start date',
  stopped_on: 'stop date',
  category: 'type',
  diet_notes: 'diet notes',
  sort_order: 'order',
}
