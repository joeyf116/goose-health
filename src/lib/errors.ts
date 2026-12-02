import { notifications } from '@mantine/notifications'

/** Turn any thrown value into a sentence a person can act on. */
export function friendlyError(e: unknown): string {
  const raw =
    typeof e === 'string'
      ? e
      : e && typeof e === 'object' && 'message' in e && typeof e.message === 'string'
        ? e.message
        : 'Something went wrong.'
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return "You're offline. Reconnect and try again."
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(raw))
    return "Couldn't reach the server. Check your connection and try again."
  if (/jwt expired|invalid jwt|refresh token/i.test(raw)) return 'Your sign-in expired. Reload the page and sign in again.'
  if (/row-level security|permission denied/i.test(raw)) return "You don't have access to that. Try signing out and back in."
  if (/violates check constraint/i.test(raw)) return 'Some of that information is not valid. Check the fields and try again.'
  return raw
}

/** Pull the `{ error }` message out of a failed supabase.functions.invoke call. */
export async function functionError(error: unknown): Promise<string> {
  const fallback = friendlyError(error)
  try {
    const body = await (error as { context?: Response }).context?.json()
    return body?.error ?? fallback
  } catch {
    return fallback
  }
}

/** Show a failed save or delete as a red notification. */
export function showError(e: unknown, title = 'Not saved') {
  notifications.show({ color: 'red', title, message: friendlyError(e) })
}
