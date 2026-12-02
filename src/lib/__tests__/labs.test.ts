import { describe, expect, it } from 'vitest'
import { labFlag, weightText } from '../format'
import { latestByTest, latestOutOfRange } from '../labs'
import type { LabResult } from '../types'

const lab = (analyte: string, collected_on: string, value: number | null, ref_low: number | null = 10, ref_high: number | null = 100) =>
  ({ id: `${analyte}-${collected_on}`, analyte, collected_on, value, ref_low, ref_high }) as LabResult

describe('labFlag', () => {
  it('flags values outside the range', () => {
    expect(labFlag(lab('ALT', '2026-01-01', 5))).toBe('low')
    expect(labFlag(lab('ALT', '2026-01-01', 101))).toBe('high')
    expect(labFlag(lab('ALT', '2026-01-01', 100))).toBe('normal')
    expect(labFlag(lab('ALT', '2026-01-01', 10))).toBe('normal')
  })
  it('handles missing values and one-sided ranges', () => {
    expect(labFlag(lab('ALT', '2026-01-01', null))).toBeNull()
    expect(labFlag(lab('SDMA', '2026-01-01', 20, null, 14))).toBe('high')
    expect(labFlag(lab('X', '2026-01-01', 20, null, null))).toBeNull()
  })
})

describe('latestOutOfRange', () => {
  it('uses only the most recent result for each test', () => {
    const labs = [
      lab('ALT', '2026-11-01', 300), // was high
      lab('ALT', '2026-12-01', 50), // now normal
      lab('ACTH', '2026-12-01', 50),
      lab('ALKP', '2026-11-01', 900), // still high, from an older panel
    ]
    expect(latestOutOfRange(labs).map((l) => l.analyte)).toEqual(['ALKP'])
  })

  it('treats test names case- and space-insensitively', () => {
    const labs = [lab('alt ', '2026-12-01', 500), lab('ALT', '2026-11-01', 50)]
    expect(latestByTest(labs).size).toBe(1)
    expect(latestOutOfRange(labs)).toHaveLength(1)
  })

  it('does not depend on the input order', () => {
    const labs = [lab('ALT', '2026-11-01', 300), lab('ALT', '2026-12-01', 50)]
    expect(latestOutOfRange(labs)).toEqual([])
    expect(latestOutOfRange([...labs].reverse())).toEqual([])
  })
})

describe('weightText', () => {
  it('shows pounds from stored kilograms', () => {
    expect(weightText(32.66)).toBe('72.0 lb')
    expect(weightText('10')).toBe('22.0 lb')
    expect(weightText(null)).toBeNull()
  })
})
