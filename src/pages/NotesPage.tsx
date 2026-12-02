import { LoadError } from '../components/LoadError'
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Modal,
  Stack,
  TagsInput,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { modals } from '@mantine/modals'
import { IconEdit, IconPlus, IconSearch, IconTrash } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { Markdown } from '../components/Markdown'
import { PageHeader } from '../components/PageHeader'
import { fmtDate, today } from '../lib/format'
import { showError } from '../lib/errors'
import { supabase } from '../lib/supabase'
import type { Note } from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'

const SUGGESTED_TAGS = ['symptoms', 'appetite', 'energy', 'meds', 'vet visit', 'question for vet', 'research', 'weight']

export function NotesPage() {
  const [opened, { open, close }] = useDisclosure()
  const [editing, setEditing] = useState<Partial<Note>>({})
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)

  const { data, loading, error, reload } = useAsync(async () =>
    unwrap(
      await supabase.from('notes').select('*').order('note_date', { ascending: false }).order('created_at', { ascending: false }),
    ) as Note[],
  )

  const notes = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data ?? []).filter(
      (n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || n.tags.some((t) => t.includes(q)),
    )
  }, [data, query])

  function startNew() {
    setEditing({ note_date: today(), title: '', body: '', tags: [] })
    open()
  }

  async function save() {
    if (!editing.title?.trim()) return
    setSaving(true)
    const payload = {
      note_date: editing.note_date || today(),
      title: editing.title.trim(),
      body: editing.body ?? '',
      tags: (editing.tags ?? []).map((t) => t.toLowerCase()),
    }
    const res = editing.id
      ? await supabase.from('notes').update(payload).eq('id', editing.id)
      : await supabase.from('notes').insert(payload)
    setSaving(false)
    if (res.error) {
      showError(res.error)
      return
    }
    close()
    reload()
  }

  function remove(n: Note) {
    modals.openConfirmModal({
      title: 'Delete note?',
      children: <Text size="sm">“{n.title}”</Text>,
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        const { error } = await supabase.from('notes').delete().eq('id', n.id)
        if (error) showError(error, 'Not deleted')
        reload()
      },
    })
  }

  return (
    <>
      <PageHeader
        title="Notes & journal"
        description="Daily observations, vet visit notes, questions and findings. The AI reads the most recent 25."
        actions={
          <Button leftSection={<IconPlus size={16} />} onClick={startNew}>
            New note
          </Button>
        }
      />
      <TextInput
        mb="md"
        placeholder="Search notes"
        leftSection={<IconSearch size={16} />}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
      />
      {loading && !data ? (
        <Group justify="center" p="xl">
          <Loader />
        </Group>
      ) : error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : notes.length === 0 ? (
        <Card withBorder radius="md" p="xl">
          <Text c="dimmed" ta="center">
            No notes yet. Jot down how Goose is doing today. Small details add up.
          </Text>
        </Card>
      ) : (
        <Stack>
          {notes.map((n) => (
            <Card key={n.id} withBorder radius="md">
              <Group justify="space-between" align="flex-start" wrap="nowrap">
                <div>
                  <Text size="xs" c="dimmed">
                    {fmtDate(n.note_date)}
                  </Text>
                  <Title order={4}>{n.title}</Title>
                </div>
                <Group gap={4} wrap="nowrap">
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    aria-label="Edit"
                    onClick={() => {
                      setEditing(n)
                      open()
                    }}
                  >
                    <IconEdit size={16} />
                  </ActionIcon>
                  <ActionIcon variant="subtle" color="gray" aria-label="Delete" onClick={() => remove(n)}>
                    <IconTrash size={16} />
                  </ActionIcon>
                </Group>
              </Group>
              {n.tags.length > 0 && (
                <Group gap={4} mt={4}>
                  {n.tags.map((t) => (
                    <Badge key={t} size="xs" variant="light">
                      {t}
                    </Badge>
                  ))}
                </Group>
              )}
              {n.body && (
                <div style={{ marginTop: 8 }}>
                  <Markdown>{n.body}</Markdown>
                </div>
              )}
            </Card>
          ))}
        </Stack>
      )}
      <Modal opened={opened} onClose={close} title={editing.id ? 'Edit note' : 'New note'} size="lg">
        <Stack>
          <Group grow>
            <TextInput
              label="Date"
              type="date"
              value={editing.note_date ?? ''}
              onChange={(e) => setEditing((x) => ({ ...x, note_date: e.currentTarget.value }))}
            />
            <TagsInput
              label="Tags"
              data={SUGGESTED_TAGS}
              value={editing.tags ?? []}
              onChange={(tags) => setEditing((x) => ({ ...x, tags }))}
            />
          </Group>
          <TextInput
            label="Title"
            required
            value={editing.title ?? ''}
            onChange={(e) => setEditing((x) => ({ ...x, title: e.currentTarget.value }))}
          />
          <Textarea
            label="Note"
            description="Markdown is supported."
            autosize
            minRows={6}
            value={editing.body ?? ''}
            onChange={(e) => setEditing((x) => ({ ...x, body: e.currentTarget.value }))}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={close}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving} disabled={!editing.title?.trim()}>
              Save
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}
