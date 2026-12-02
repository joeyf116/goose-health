import { labFlag } from './format'
import type { LabResult } from './types'

/** Normalised test name, so "ALT" and "alt " count as the same test. */
export const testKey = (analyte: string) => analyte.trim().toLowerCase()

/** The most recent result for each test. */
export function latestByTest(labs: LabResult[]) {
  const out = new Map<string, LabResult>()
  for (const l of labs) {
    const k = testKey(l.analyte)
    const cur = out.get(k)
    if (!cur || l.collected_on > cur.collected_on) out.set(k, l)
  }
  return out
}

/**
 * Tests whose latest result is outside its reference range, newest first.
 * An older abnormal result that has since come back normal is not included.
 */
export function latestOutOfRange(labs: LabResult[]) {
  return [...latestByTest(labs).values()]
    .filter((l) => {
      const f = labFlag(l)
      return f === 'high' || f === 'low'
    })
    .sort((a, b) => b.collected_on.localeCompare(a.collected_on) || a.analyte.localeCompare(b.analyte))
}
