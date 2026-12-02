import { describe, expect, it } from 'vitest'
import { nextDue, slotsFor } from '../care'
import { friendlyError } from '../errors'

describe('nextDue', () => {
  it('adds the interval to the last dose', () => {
    expect(nextDue({ last_given: '2026-09-04', interval_days: 84 })?.format('YYYY-MM-DD')).toBe('2026-11-27')
  })
  it('is unknown without both fields', () => {
    expect(nextDue({ last_given: null, interval_days: 30 })).toBeNull()
    expect(nextDue({ last_given: '2026-09-04', interval_days: null })).toBeNull()
  })
})

describe('slotsFor', () => {
  it('places items on the daily schedule', () => {
    expect(slotsFor('am_pm')).toEqual(['am', 'pm'])
    expect(slotsFor('three_times')).toEqual(['am', 'afternoon', 'pm'])
    expect(slotsFor('interval')).toEqual([])
  })
})

describe('friendlyError', () => {
  it('explains network and permission failures in plain words', () => {
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/connection/)
    expect(friendlyError(new Error('new row violates row-level security policy'))).toMatch(/access/)
    expect(friendlyError(new Error('violates check constraint "x"'))).toMatch(/not valid/)
    expect(friendlyError(new Error('Something specific'))).toBe('Something specific')
  })
})

describe('friendlyError with Supabase error objects', () => {
  it('reads the message from a plain object', () => {
    expect(friendlyError({ message: 'duplicate key', code: '23505' })).toBe('duplicate key')
  })
})
