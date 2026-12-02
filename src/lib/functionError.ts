/** Pull the `{ error }` message out of a failed supabase.functions.invoke call. */
export async function functionError(error: unknown): Promise<string> {
  const fallback = error instanceof Error ? error.message : String(error)
  try {
    const body = await (error as { context?: Response }).context?.json()
    return body?.error ?? fallback
  } catch {
    return fallback
  }
}
