import { supabase } from './supabase'
import type { FamilyMember } from './types'

let cache: Promise<FamilyMember[]> | null = null

export function loadFamily() {
  if (!cache) {
    cache = Promise.resolve(
      supabase
        .from('family_members')
        .select('email, display_name')
        .then(({ data }) => (data ?? []) as FamilyMember[]),
    )
  }
  return cache
}

/** "Joey" if a display name is set, else the part of the email before the @. */
export function personName(email: string | null | undefined, family: FamilyMember[]) {
  if (!email) return 'Someone'
  const m = family.find((f) => f.email.toLowerCase() === email.toLowerCase())
  return m?.display_name || email.split('@')[0]
}
