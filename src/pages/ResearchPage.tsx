import {
  ActionIcon,
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  Checkbox,
  Grid,
  Group,
  Loader,
  MultiSelect,
  NavLink,
  Paper,
  ScrollArea,
  Select,
  Stack,
  Text,
  Textarea,
} from '@mantine/core'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { IconPlus, IconSend, IconSparkles, IconTrash, IconUser } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Markdown } from '../components/Markdown'
import { PageHeader } from '../components/PageHeader'
import { fmtDate } from '../lib/format'
import { showError } from '../lib/errors'
import { supabase } from '../lib/supabase'
import type { AiMessage, AiThread, DocumentRow } from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'

const STARTERS = [
  'Summarize Goose’s current health picture from his labs, notes and records. What are the biggest concerns?',
  'Which lab values are trending in the wrong direction, and what conditions could explain the pattern?',
  'What does recent veterinary research say about treatment options and prognosis for his diagnosis?',
  'Help us prepare questions for our next vet appointment.',
  'What quality-of-life signs should we be watching for, and how do vets assess it?',
]

export function ResearchPage() {
  const [params, setParams] = useSearchParams()
  const [threadId, setThreadId] = useState<string | null>(params.get('thread'))
  const [question, setQuestion] = useState(params.get('q') ?? '')
  const [docIds, setDocIds] = useState<string[]>(params.get('doc') ? [params.get('doc')!] : [])
  const [includeLabs, setIncludeLabs] = useState(true)
  const [includeNotes, setIncludeNotes] = useState(true)
  const [sending, setSending] = useState(false)
  const [messages, setMessages] = useState<AiMessage[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)

  const threads = useAsync(async () =>
    unwrap(await supabase.from('ai_threads').select('*').order('created_at', { ascending: false })) as AiThread[],
  )
  const docs = useAsync(async () =>
    unwrap(await supabase.from('documents').select('*').order('created_at', { ascending: false })) as DocumentRow[],
  )

  // Load messages for the selected thread; poll while an answer is streaming.
  useEffect(() => {
    if (!threadId) {
      setMessages([])
      return
    }
    let cancelled = false
    let timer: number | undefined
    const load = async () => {
      const { data, error } = await supabase
        .from('ai_messages')
        .select('*')
        .eq('thread_id', threadId)
        .order('created_at', { ascending: true })
      if (cancelled) return
      if (error) {
        notifications.show({ color: 'red', message: error.message })
        return
      }
      setMessages(data as AiMessage[])
      if ((data as AiMessage[]).some((m) => m.status === 'streaming')) timer = window.setTimeout(load, 2000)
    }
    load()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [threadId, sending])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, messages[messages.length - 1]?.content.length])

  const streaming = messages.some((m) => m.status === 'streaming')
  const docName = (id: string) => docs.data?.find((d) => d.id === id)?.title ?? 'document'

  function selectThread(id: string | null) {
    setThreadId(id)
    const next = new URLSearchParams()
    if (id) next.set('thread', id)
    setParams(next, { replace: true })
  }

  async function send() {
    if (!question.trim()) return
    setSending(true)
    const { data, error } = await supabase.functions.invoke('research', {
      body: {
        question: question.trim(),
        thread_id: threadId ?? undefined,
        document_ids: docIds,
        include_labs: includeLabs,
        include_notes: includeNotes,
      },
    })
    if (error) {
      let message = error.message
      try {
        const body = await (error as { context?: Response }).context?.json()
        if (body?.error) message = body.error
      } catch {
        /* keep default message */
      }
      notifications.show({ color: 'red', title: 'Could not start research', message })
      setSending(false)
      return
    }
    setQuestion('')
    setDocIds([])
    if (!threadId) {
      selectThread(data.thread_id)
      threads.reload()
    }
    setSending(false)
  }

  function removeThread(t: AiThread) {
    modals.openConfirmModal({
      title: 'Delete this conversation?',
      children: <Text size="sm">“{t.title}”</Text>,
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        const { error } = await supabase.from('ai_threads').delete().eq('id', t.id)
        if (error) return showError(error, 'Not deleted')
        if (threadId === t.id) selectThread(null)
        threads.reload()
      },
    })
  }

  return (
    <>
      <PageHeader
        title="AI research"
        description="Ask questions about Goose. Claude reads his profile, labs, notes and any documents you attach, and searches published veterinary research."
      />
      <Grid>
        <Grid.Col span={12} hiddenFrom="md">
          <Group gap="xs" wrap="nowrap">
            <Select
              style={{ flex: 1 }}
              placeholder="Past conversations"
              data={(threads.data ?? []).map((t) => ({ value: t.id, label: t.title }))}
              value={threadId}
              onChange={(v) => selectThread(v)}
              clearable
              searchable
            />
            <ActionIcon size="lg" variant="light" aria-label="New conversation" onClick={() => selectThread(null)}>
              <IconPlus size={18} />
            </ActionIcon>
          </Group>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 3 }} visibleFrom="md">
          <Card withBorder radius="md" p="xs">
            <Button fullWidth variant="light" leftSection={<IconPlus size={16} />} mb="xs" onClick={() => selectThread(null)}>
              New conversation
            </Button>
            <ScrollArea.Autosize mah={520}>
              {threads.loading && !threads.data ? (
                <Loader size="sm" />
              ) : (
                threads.data?.map((t) => (
                  <NavLink
                    key={t.id}
                    label={<Text size="sm" lineClamp={2}>{t.title}</Text>}
                    description={fmtDate(t.created_at)}
                    active={t.id === threadId}
                    onClick={() => selectThread(t.id)}
                    style={{ borderRadius: 8 }}
                    rightSection={
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        color="gray"
                        aria-label="Delete conversation"
                        onClick={(e) => {
                          e.stopPropagation()
                          removeThread(t)
                        }}
                      >
                        <IconTrash size={12} />
                      </ActionIcon>
                    }
                  />
                ))
              )}
            </ScrollArea.Autosize>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 9 }}>
          <Stack>
            {!threadId && (
              <Card withBorder radius="md">
                <Text fw={600} mb="xs">
                  Ideas to start with
                </Text>
                <Stack gap={6}>
                  {STARTERS.map((s) => (
                    <Anchor key={s} size="sm" onClick={() => setQuestion(s)}>
                      {s}
                    </Anchor>
                  ))}
                </Stack>
              </Card>
            )}
            {messages.map((m) => (
              <Paper
                key={m.id}
                withBorder
                radius="md"
                p="md"
                bg={m.role === 'user' ? 'var(--mantine-color-teal-0)' : 'white'}
              >
                <Group gap="xs" mb="xs">
                  {m.role === 'user' ? <IconUser size={16} /> : <IconSparkles size={16} color="var(--mantine-color-teal-7)" />}
                  <Text size="xs" c="dimmed">
                    {m.role === 'user' ? 'You' : 'Claude'} · {fmtDate(m.created_at)}
                  </Text>
                  {m.status === 'streaming' && (
                    <Badge size="xs" variant="light" leftSection={<Loader size={8} />}>
                      researching
                    </Badge>
                  )}
                </Group>
                {m.role === 'user' ? (
                  <>
                    <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
                      {m.content}
                    </Text>
                    {m.document_ids.length > 0 && (
                      <Group gap={4} mt="xs">
                        {m.document_ids.map((id) => (
                          <Badge key={id} size="xs" variant="outline">
                            {docName(id)}
                          </Badge>
                        ))}
                      </Group>
                    )}
                  </>
                ) : m.status === 'streaming' && !m.content ? (
                  <Text size="sm" c="dimmed">
                    Reading Goose’s records and searching veterinary literature. This can take a minute or two.
                  </Text>
                ) : (
                  <Markdown>{m.content}</Markdown>
                )}
                {m.status === 'error' && (
                  <Alert color="red" mt="sm" title="Something went wrong">
                    {m.error}
                  </Alert>
                )}
                {m.sources?.length > 0 && (
                  <Stack gap={2} mt="sm">
                    <Text size="xs" fw={600} c="dimmed">
                      Sources
                    </Text>
                    {m.sources.map((s) => (
                      <Anchor key={s.url} href={s.url} target="_blank" rel="noreferrer" size="xs">
                        {s.title || s.url}
                      </Anchor>
                    ))}
                  </Stack>
                )}
              </Paper>
            ))}
            <div ref={bottomRef} />
            <Card withBorder radius="md">
              <Stack gap="sm">
                <Textarea
                  placeholder={threadId ? 'Ask a follow-up…' : 'What would you like to understand about Goose’s health?'}
                  autosize
                  minRows={3}
                  value={question}
                  onChange={(e) => setQuestion(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send()
                  }}
                />
                <MultiSelect
                  placeholder="Attach documents for Claude to read (PDFs, images, text)"
                  searchable
                  clearable
                  data={(docs.data ?? []).map((d) => ({ value: d.id, label: d.title }))}
                  value={docIds}
                  onChange={setDocIds}
                  maxValues={20}
                />
                <Group justify="space-between" gap="sm">
                  <Group gap="md">
                    <Checkbox label="Include lab results" checked={includeLabs} onChange={(e) => setIncludeLabs(e.currentTarget.checked)} />
                    <Checkbox label="Include notes" checked={includeNotes} onChange={(e) => setIncludeNotes(e.currentTarget.checked)} />
                  </Group>
                  <Button
                    leftSection={<IconSend size={16} />}
                    onClick={send}
                    loading={sending}
                    disabled={!question.trim() || streaming}
                  >
                    Ask
                  </Button>
                </Group>
                <Text size="xs" c="dimmed">
                  AI research supports your vet’s judgment; it doesn’t replace an exam. If Goose seems to be in distress,
                  call your vet or an emergency clinic.
                </Text>
              </Stack>
            </Card>
          </Stack>
        </Grid.Col>
      </Grid>
    </>
  )
}
