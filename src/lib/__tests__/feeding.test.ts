import { describe, expect, it } from 'vitest'
import { dayChanges, emptyDraft, groupByDate, mealForHour, planByMeal } from '../feeding'
import type { FeedingLog } from '../types'

describe('mealForHour', () => {
  it('picks morning, afternoon or dinner from the clock', () => {
    expect(mealForHour(2)).toBe('late')
    expect(mealForHour(6)).toBe('am')
    expect(mealForHour(10)).toBe('am')
    expect(mealForHour(11)).toBe('afternoon')
    expect(mealForHour(15)).toBe('afternoon')
    expect(mealForHour(16)).toBe('pm')
    expect(mealForHour(19)).toBe('pm')
    expect(mealForHour(20)).toBe('late')
    expect(mealForHour(23)).toBe('late')
  })
})

describe('planByMeal', () => {
  const base = { category: 'feeding' as const, status: 'active' as const, instructions: null }
  it('uses active feeding items for each meal', () => {
    const plan = planByMeal([
      { ...base, timing: 'am', amount: '8.8 oz canned', instructions: 'Shared with afternoon' },
      { ...base, timing: 'pm', amount: '8.8 oz canned' },
    ])
    expect(plan).toEqual({ am: '8.8 oz canned · Shared with afternoon', pm: '8.8 oz canned' })
  })
  it('ignores stopped items, meds and non-meal timings', () => {
    const plan = planByMeal([
      { ...base, timing: 'am', amount: 'old', status: 'stopped' },
      { ...base, timing: 'pm', amount: '75 mg', category: 'medication' },
      { ...base, timing: 'daily', amount: 'x' },
    ])
    expect(plan).toEqual({})
  })
})

describe('dayChanges', () => {
  it('saves filled meals with trimmed text and blank fields as null', () => {
    const { upserts, deletes } = dayChanges(
      '2026-12-02',
      { am: { intake: 'most', amount_eaten: '  about 6 oz ', substitution: '', notes: '   ' }, pm: emptyDraft() },
      [],
    )
    expect(deletes).toEqual([])
    expect(upserts).toEqual([
      { log_date: '2026-12-02', meal: 'am', intake: 'most', amount_eaten: 'about 6 oz', substitution: null, notes: null },
    ])
  })

  it('counts a note without an intake as filled', () => {
    const { upserts } = dayChanges('2026-12-02', { snack: { ...emptyDraft(), notes: 'pumpkin' } }, [])
    expect(upserts).toHaveLength(1)
  })

  it('deletes a meal that was logged before and is now cleared', () => {
    const { upserts, deletes } = dayChanges('2026-12-02', { am: emptyDraft(), pm: emptyDraft() }, [{ meal: 'am' }])
    expect(upserts).toEqual([])
    expect(deletes).toEqual(['am'])
  })

  it('caps very long text', () => {
    const { upserts } = dayChanges('2026-12-02', { am: { ...emptyDraft(), notes: 'x'.repeat(5000) } }, [])
    expect(upserts[0].notes).toHaveLength(2000)
  })
})

describe('groupByDate', () => {
  it('groups entries by day', () => {
    const logs = [
      { log_date: '2026-12-02', meal: 'am' },
      { log_date: '2026-12-01', meal: 'pm' },
      { log_date: '2026-12-02', meal: 'pm' },
    ] as FeedingLog[]
    const g = groupByDate(logs)
    expect(g.get('2026-12-02')?.map((l) => l.meal)).toEqual(['am', 'pm'])
    expect(g.get('2026-12-01')).toHaveLength(1)
  })
})
