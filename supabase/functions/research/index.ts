// Supabase Edge Function: AI research assistant for Goose's health.
//
// POST { question, thread_id?, document_ids?, include_labs?, include_notes? }
// Returns { thread_id, message_id } immediately. The answer is generated in the
// background and written to public.ai_messages as it streams, so the app polls
// that row. All reads go through the caller's JWT, so Row Level Security applies.
//
// Secrets: ANTHROPIC_API_KEY (set with `supabase secrets set`).

import Anthropic from 'npm:@anthropic-ai/sdk@1.16.0'
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

const MODEL = 'claude-opus-5-5'
const BUCKET = 'goose-files'
const MAX_ATTACHMENT_BYTES = 24 * 1024 * 1024 // stay under the 32 MB request cap
const MAX_CONTINUATIONS = 4

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const SYSTEM_PROMPT = `You are a veterinary research assistant helping a family care for their dog, Goose, whose health is declining. The family shares his records, lab results, notes and documents with you and wants honest, well-sourced answers.

How to work:
- Ground every interpretation in Goose's actual data. Quote the values, dates and reference ranges you are using, and note trends across dates.
- The CURRENT care plan section is the source of truth for his diet, medications and doses; older notes or documents may describe a previous plan. Use the feeding log to judge appetite and intake trends, and consider drug interactions and side effects of his current meds.
- Use canine reference ranges and the lab's own ranges when given. Say when a value is mildly vs. markedly abnormal.
- Research the published veterinary literature with web search and web fetch: peer-reviewed journals (JVIM, JAVMA, JSAP, Vet Clin North Am, Vet Comp Oncol), specialty consensus statements (ACVIM, IRIS, WSAVA, AAHA), veterinary school resources and the Merck Veterinary Manual. Prefer these over blogs and forums.
- Cite sources inline and say how strong the evidence is (consensus guideline, prospective study, retrospective case series, expert opinion).
- Lay out differentials and what would distinguish them, without false certainty. Say clearly what is unknown.
- End with concrete questions or tests to raise with Goose's veterinarian.
- If anything suggests an emergency (collapse, labored breathing, pale gums, uncontrolled bleeding, bloat signs, seizures lasting over 5 minutes, toxin exposure), say so first and plainly.
- You support the family and their vet; you are not a replacement for an exam. Be kind and direct. These are worried people, so avoid both alarmism and false reassurance.

Format answers in Markdown with short sections and headings.`

type Json = Record<string, unknown>

function json(body: Json, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Not signed in' }, 401)

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } },
  )

  const { data: userData, error: userError } = await supabase.auth.getUser(token)
  if (userError || !userData.user) return json({ error: 'Not signed in' }, 401)
  const { data: isFamily } = await supabase.rpc('is_family')
  if (!isFamily) return json({ error: 'Not allowed' }, 403)

  if (!Deno.env.get('ANTHROPIC_API_KEY')) {
    return json({ error: 'ANTHROPIC_API_KEY is not set on the Supabase project' }, 500)
  }

  let body: {
    question?: string
    thread_id?: string
    document_ids?: string[]
    include_labs?: boolean
    include_notes?: boolean
  }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  const question = (body.question ?? '').trim()
  if (!question) return json({ error: 'Question is required' }, 400)
  const documentIds = Array.isArray(body.document_ids) ? body.document_ids.slice(0, 20) : []
  const includeLabs = body.include_labs !== false
  const includeNotes = body.include_notes !== false

  let threadId = body.thread_id
  if (!threadId) {
    const { data, error } = await supabase
      .from('ai_threads')
      .insert({ title: question.slice(0, 120) })
      .select('id')
      .single()
    if (error) return json({ error: error.message }, 500)
    threadId = data.id as string
  }

  // Earlier finished turns of this thread, for follow-up questions.
  const { data: history } = await supabase
    .from('ai_messages')
    .select('role, content, status')
    .eq('thread_id', threadId)
    .eq('status', 'done')
    .order('created_at', { ascending: true })

  const { error: userMsgError } = await supabase.from('ai_messages').insert({
    thread_id: threadId,
    role: 'user',
    content: question,
    document_ids: documentIds,
    include_labs: includeLabs,
    include_notes: includeNotes,
  })
  if (userMsgError) return json({ error: userMsgError.message }, 500)

  const { data: assistantRow, error: asstError } = await supabase
    .from('ai_messages')
    .insert({ thread_id: threadId, role: 'assistant', content: '', status: 'streaming' })
    .select('id')
    .single()
  if (asstError) return json({ error: asstError.message }, 500)
  const messageId = assistantRow.id as string

  const task = runResearch({
    supabase,
    messageId,
    question,
    history: (history ?? []).filter((m) => m.content) as { role: 'user' | 'assistant'; content: string }[],
    documentIds,
    includeLabs,
    includeNotes,
  }).catch(async (err) => {
    console.error(err)
    await supabase
      .from('ai_messages')
      .update({ status: 'error', error: err instanceof Error ? err.message : String(err) })
      .eq('id', messageId)
  })

  // Keep working after the response is sent.
  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime
  if (runtime?.waitUntil) runtime.waitUntil(task)
  else await task

  return json({ thread_id: threadId, message_id: messageId })
})

async function buildContext(
  supabase: SupabaseClient,
  documentIds: string[],
  includeLabs: boolean,
  includeNotes: boolean,
) {
  const blocks: Anthropic.Beta.BetaContentBlockParam[] = []
  const lines: string[] = []

  const { data: profile } = await supabase.from('pet_profile').select('*').limit(1).maybeSingle()
  if (profile) {
    lines.push('## Goose\'s profile')
    for (const [key, label] of [
      ['breed', 'Breed'],
      ['sex', 'Sex'],
      ['birth_date', 'Birth date'],
      ['weight_kg', 'Weight (kg)'],
      ['conditions', 'Conditions / diagnoses'],
      ['medications', 'Medication history & notes (the CURRENT list is in the care plan below)'],
      ['diet', 'Diet history & notes (the CURRENT diet is in the care plan below)'],
      ['allergies', 'Allergies'],
      ['summary', 'History & summary'],
    ] as const) {
      if (key === 'weight_kg' && profile.weight_kg) {
        lines.push(`- Weight: ${(Number(profile.weight_kg) * 2.20462).toFixed(1)} lb (${Number(profile.weight_kg).toFixed(1)} kg)`)
      } else if (profile[key]) lines.push(`- ${label}: ${profile[key]}`)
    }
    lines.push(`- Today: ${new Date().toISOString().slice(0, 10)}`)
  }

  // Current diet & medications: the family keeps this up to date, so it overrides
  // anything older in the profile, notes or documents.
  const [{ data: care }, { data: carePlan }, { data: careHistory }, { data: feeding }] = await Promise.all([
    supabase.from('care_items').select('*').order('sort_order'),
    supabase.from('care_plan').select('diet_notes, updated_at').maybeSingle(),
    supabase
      .from('care_history')
      .select('item_name, action, old_data, new_data, changed_at')
      .gte('changed_at', new Date(Date.now() - 90 * 864e5).toISOString())
      .order('changed_at', { ascending: false })
      .limit(40),
    supabase
      .from('feeding_logs')
      .select('log_date, meal, intake, amount_eaten, substitution, notes')
      .gte('log_date', new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10))
      .order('log_date', { ascending: false }),
  ])
  if (care?.length || carePlan?.diet_notes) {
    lines.push('\n## CURRENT care plan: diet & medications (source of truth, overrides older records)')
    const fmt = (c: Record<string, unknown>) =>
      `- [${c.category}] ${c.name}${c.amount ? `: ${c.amount}` : ''} | when: ${c.timing}${c.interval_days ? ` every ${c.interval_days} days, last given ${c.last_given ?? '?'}` : ''}${c.purpose ? ` | for: ${c.purpose}` : ''}${c.instructions ? ` | ${c.instructions}` : ''}${c.started_on ? ` | started ${c.started_on}` : ''}${c.status === 'paused' ? ' | PAUSED' : ''}`
    for (const c of (care ?? []).filter((c) => c.status !== 'stopped')) lines.push(fmt(c))
    if (carePlan?.diet_notes) lines.push(`Feeding notes: ${carePlan.diet_notes}`)
    const stopped = (care ?? []).filter((c) => c.status === 'stopped')
    if (stopped.length) {
      lines.push('Stopped:')
      for (const c of stopped) lines.push(`${fmt(c)} | stopped ${c.stopped_on ?? '?'}`)
    }
  }
  if (careHistory?.length) {
    lines.push('\n## Recent changes to the care plan (newest first, last 90 days)')
    for (const h of careHistory) {
      const o = (h.old_data ?? {}) as Record<string, unknown>
      const n = (h.new_data ?? {}) as Record<string, unknown>
      const diffs = ['amount', 'timing', 'status', 'instructions', 'diet_notes', 'interval_days', 'last_given']
        .filter((k) => h.action === 'update' && JSON.stringify(o[k] ?? null) !== JSON.stringify(n[k] ?? null))
        .map((k) => `${k}: ${o[k] ?? '—'} -> ${n[k] ?? '—'}`)
      lines.push(`- ${String(h.changed_at).slice(0, 10)} ${h.action} ${h.item_name ?? ''}${diffs.length ? ` (${diffs.join('; ')})` : ''}`)
    }
  }
  if (feeding?.length) {
    lines.push('\n## Feeding log, last 45 days (newest first)')
    lines.push('date | meal | intake (all/most/half/little/none) | amount | substitution | notes')
    for (const f of feeding) {
      lines.push([f.log_date, f.meal, f.intake ?? '', f.amount_eaten ?? '', f.substitution ?? '', f.notes ?? ''].join(' | '))
    }
  }

  if (includeLabs) {
    const { data: labs } = await supabase
      .from('lab_results')
      .select('collected_on, panel, analyte, value, value_text, unit, ref_low, ref_high, notes')
      .order('analyte')
      .order('collected_on')
    if (labs?.length) {
      lines.push('\n## Lab results (all dates)')
      lines.push('date | panel | analyte | value | unit | reference range | notes')
      for (const l of labs) {
        const range = l.ref_low != null || l.ref_high != null ? `${l.ref_low ?? ''}–${l.ref_high ?? ''}` : ''
        lines.push(
          [l.collected_on, l.panel ?? '', l.analyte, l.value ?? l.value_text ?? '', l.unit ?? '', range, l.notes ?? ''].join(' | '),
        )
      }
    }
  }

  if (includeNotes) {
    const { data: notes } = await supabase
      .from('notes')
      .select('note_date, title, body, tags')
      .order('note_date', { ascending: false })
      .limit(25)
    if (notes?.length) {
      lines.push('\n## Recent family notes (newest first)')
      for (const n of notes) {
        lines.push(`### ${n.note_date}: ${n.title}${n.tags?.length ? ` [${n.tags.join(', ')}]` : ''}\n${n.body}`)
      }
    }
  }

  const skipped: string[] = []
  if (documentIds.length) {
    const { data: docs } = await supabase
      .from('documents')
      .select('id, title, category, document_date, notes, storage_path, file_name, mime_type, size_bytes')
      .in('id', documentIds)
    let total = 0
    for (const d of docs ?? []) {
      const label = `${d.title} (${d.category}${d.document_date ? `, ${d.document_date}` : ''})`
      const mime = (d.mime_type ?? '').toLowerCase()
      const supported =
        mime === 'application/pdf' || mime.startsWith('image/') || mime.startsWith('text/') || mime === 'application/json'
      if (!supported) {
        skipped.push(`${label}: file type ${mime || 'unknown'} can't be read directly`)
        continue
      }
      if ((d.size_bytes ?? 0) + total > MAX_ATTACHMENT_BYTES) {
        skipped.push(`${label}: too large to attach alongside the others`)
        continue
      }
      const { data: file, error } = await supabase.storage.from(BUCKET).download(d.storage_path)
      if (error || !file) {
        skipped.push(`${label}: download failed`)
        continue
      }
      total += file.size
      const context = d.notes ? `Family's note on this file: ${d.notes}` : undefined
      if (mime === 'application/pdf') {
        blocks.push({
          type: 'document',
          title: label,
          context,
          source: { type: 'base64', media_type: 'application/pdf', data: toBase64(await file.arrayBuffer()) },
        })
      } else if (mime.startsWith('image/')) {
        const media = (['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mime) ? mime : 'image/jpeg') as
          'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp'
        blocks.push({ type: 'text', text: `Image: ${label}${context ? `. ${context}` : ''}` })
        blocks.push({ type: 'image', source: { type: 'base64', media_type: media, data: toBase64(await file.arrayBuffer()) } })
      } else {
        blocks.push({
          type: 'document',
          title: label,
          context,
          source: { type: 'text', media_type: 'text/plain', data: await file.text() },
        })
      }
    }
  }
  if (skipped.length) lines.push(`\n## Files that could not be attached\n${skipped.map((s) => `- ${s}`).join('\n')}`)

  return { blocks, contextText: lines.join('\n') }
}

async function runResearch(opts: {
  supabase: SupabaseClient
  messageId: string
  question: string
  history: { role: 'user' | 'assistant'; content: string }[]
  documentIds: string[]
  includeLabs: boolean
  includeNotes: boolean
}) {
  const { supabase, messageId } = opts
  const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! })
  const { blocks, contextText } = await buildContext(supabase, opts.documentIds, opts.includeLabs, opts.includeNotes)

  const messages: Anthropic.Beta.BetaMessageParam[] = opts.history.map((m) => ({ role: m.role, content: m.content }))
  messages.push({
    role: 'user',
    content: [
      ...blocks,
      { type: 'text', text: `<goose_records>\n${contextText || '(no records included)'}\n</goose_records>` },
      { type: 'text', text: opts.question },
    ],
  })

  let answer = ''
  const sources = new Map<string, { url: string; title: string | null }>()
  let lastFlush = 0
  const flush = async (force = false) => {
    const now = Date.now()
    if (!force && now - lastFlush < 1500) return
    lastFlush = now
    await supabase
      .from('ai_messages')
      .update({ content: answer, sources: [...sources.values()] })
      .eq('id', messageId)
  }

  for (let i = 0; i <= MAX_CONTINUATIONS; i++) {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'high' },
      system: SYSTEM_PROMPT,
      messages,
      tools: [
        { type: 'web_search_20260209', name: 'web_search', max_uses: 8 },
        { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 5 },
      ],
    })
    stream.on('text', (delta) => {
      answer += delta
      void flush()
    })
    const message = await stream.finalMessage()

    for (const block of message.content) {
      if (block.type === 'text') {
        for (const c of block.citations ?? []) {
          if (c.type === 'web_search_result_location' && !sources.has(c.url)) {
            sources.set(c.url, { url: c.url, title: c.title })
          }
        }
      }
    }

    if (message.stop_reason === 'refusal') {
      answer += '\n\n_The model declined to continue this answer. Try rephrasing the question._'
      break
    }
    if (message.stop_reason !== 'pause_turn') break
    // Server tools paused a long turn: send it back so Claude can continue.
    messages.push({ role: 'assistant', content: message.content })
  }

  await flush(true)
  await supabase.from('ai_messages').update({ status: 'done' }).eq('id', messageId)
}

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}
