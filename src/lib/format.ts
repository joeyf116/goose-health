import dayjs from 'dayjs'
import type { LabResult } from './types'

export const fmtDate = (d: string | null | undefined) => (d ? dayjs(d).format('MMM D, YYYY') : '—')

export const fmtBytes = (n: number | null | undefined) => {
  if (n == null) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export type LabFlag = 'low' | 'high' | 'normal' | null

export function labFlag(l: Pick<LabResult, 'value' | 'ref_low' | 'ref_high'>): LabFlag {
  if (l.value == null) return null
  if (l.ref_low != null && l.value < l.ref_low) return 'low'
  if (l.ref_high != null && l.value > l.ref_high) return 'high'
  if (l.ref_low != null || l.ref_high != null) return 'normal'
  return null
}

export const today = () => dayjs().format('YYYY-MM-DD')
