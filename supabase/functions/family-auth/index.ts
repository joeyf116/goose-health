// Supabase Edge Function: family password sign-in.
//
// POST { action: 'sign_in', who, password }
//   `who` is the opaque key from public.login_names(). Returns a session the
//   app installs with supabase.auth.setSession(). Emails never reach the browser
//   before sign-in. Repeated wrong passwords lock sign-in for a while.
//
// POST { action: 'set_password', password }   (requires a signed-in family member)
//   Sets the shared family password on every family member's account, creating
//   an account for anyone on the list who has never signed in.

import { createHash, createHmac } from 'node:crypto'
import { createClient } from 'npm:@supabase/supabase-js@2'

const URL_ = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
// Server-only secret mixed into the stored password. Supabase Auth only ever
// sees the derived value, so the family password alone can't be used against
// Supabase's own sign-in endpoint to get around the lockout below.
const PEPPER = Deno.env.get('FAMILY_AUTH_PEPPER') ?? SERVICE

const LOCK_WINDOW_MIN = 15
const MAX_FAILS_PER_PERSON = 5 // per person per window
const MAX_FAILS_TOTAL = 15 // across everyone per window (guessing across names)
const MIN_PASSWORD_LENGTH = 10

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

const admin = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } })

const md5 = (text: string) => createHash('md5').update(text).digest('hex')
const derive = (password: string) => 'fa1:' + createHmac('sha256', PEPPER).update(password).digest('hex')

async function familyEmails(): Promise<string[]> {
  const { data, error } = await admin.from('family_members').select('email')
  if (error) throw new Error(error.message)
  return (data ?? []).map((r) => r.email as string)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let body: { action?: string; who?: string; password?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }

  if (body.action === 'sign_in') return signIn(req, body.who ?? '', body.password ?? '')
  if (body.action === 'set_password') return setPassword(req, body.password ?? '')
  return json({ error: 'Unknown action' }, 400)
})

async function signIn(req: Request, who: string, password: string) {
  if (!who || !password) return json({ error: 'Choose your name and enter the password.' }, 400)
  const since = new Date(Date.now() - LOCK_WINDOW_MIN * 60_000).toISOString()

  const [{ count: personFails }, { count: totalFails }] = await Promise.all([
    admin.from('login_attempts').select('id', { count: 'exact', head: true }).eq('who', who).eq('success', false).gte('attempted_at', since),
    admin.from('login_attempts').select('id', { count: 'exact', head: true }).eq('success', false).gte('attempted_at', since),
  ])
  if ((personFails ?? 0) >= MAX_FAILS_PER_PERSON || (totalFails ?? 0) >= MAX_FAILS_TOTAL) {
    return json({ error: `Too many wrong passwords. Try again in ${LOCK_WINDOW_MIN} minutes, or use the emailed link.` }, 429)
  }

  const emails = await familyEmails()
  let email: string | undefined
  for (const e of emails) if (md5(e.toLowerCase()) === who) email = e

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
  const record = (success: boolean) => admin.from('login_attempts').insert({ who, success, ip })

  if (!email) {
    await record(false)
    return json({ error: 'Wrong name or password.' }, 401)
  }

  const anon = createClient(URL_, ANON, { auth: { persistSession: false, autoRefreshToken: false } })
  let { data, error } = await anon.auth.signInWithPassword({ email, password: derive(password) })
  if (error || !data.session) {
    // Accounts set before the derived scheme still hold the plain password:
    // accept it once and upgrade the account so it stops working directly.
    const legacy = await anon.auth.signInWithPassword({ email, password })
    if (!legacy.error && legacy.data.session && legacy.data.user) {
      await admin.auth.admin.updateUserById(legacy.data.user.id, { password: derive(password) })
      data = legacy.data
      error = null
    }
  }
  if (error || !data.session) {
    await record(false)
    return json({ error: 'Wrong name or password.' }, 401)
  }
  await record(true)
  // Keep the attempt log small.
  await admin.from('login_attempts').delete().lt('attempted_at', new Date(Date.now() - 30 * 86_400_000).toISOString())
  return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
}

async function setPassword(req: Request, password: string) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Not signed in' }, 401)
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData.user?.email) return json({ error: 'Not signed in' }, 401)

  const emails = await familyEmails()
  if (!emails.some((e) => e.toLowerCase() === userData.user!.email!.toLowerCase())) {
    return json({ error: 'Not allowed' }, 403)
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return json({ error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` }, 400)
  }

  // Small family list, so one page of users is plenty.
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 200 })
  if (listError) return json({ error: listError.message }, 500)

  for (const email of emails) {
    const existing = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())
    const res = existing
      ? await admin.auth.admin.updateUserById(existing.id, { password: derive(password) })
      : await admin.auth.admin.createUser({ email, password: derive(password), email_confirm: true })
    if (res.error) return json({ error: `Could not update ${email.split('@')[0]}: ${res.error.message}` }, 500)
  }

  // A fresh password clears any lockout.
  await admin.from('login_attempts').delete().eq('success', false)
  return json({ ok: true, updated: emails.length })
}
