import { Button, Group, Modal, Select, Stack, Text, TextInput, Textarea, CloseButton, Paper } from '@mantine/core'
import { Dropzone } from '@mantine/dropzone'
import { notifications } from '@mantine/notifications'
import { IconUpload, IconFile, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { BUCKET, supabase } from '../lib/supabase'
import { CATEGORY_LABELS, type DocumentCategory } from '../lib/types'
import { fmtBytes } from '../lib/format'

const MAX_BYTES = 50 * 1024 * 1024

interface Pending {
  file: File
  title: string
}

const stripExt = (name: string) => name.replace(/\.[^.]+$/, '')
const safeName = (name: string) => name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120)

export function UploadModal({
  opened,
  onClose,
  onUploaded,
  defaultCategory = 'other',
}: {
  opened: boolean
  onClose: () => void
  onUploaded: () => void
  defaultCategory?: DocumentCategory
}) {
  const [files, setFiles] = useState<Pending[]>([])
  const [category, setCategory] = useState<DocumentCategory>(defaultCategory)
  const [date, setDate] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  function reset() {
    setFiles([])
    setDate('')
    setNotes('')
    setCategory(defaultCategory)
  }

  async function upload() {
    setBusy(true)
    let ok = 0
    for (const p of files) {
      const path = `${new Date().getFullYear()}/${crypto.randomUUID()}-${safeName(p.file.name)}`
      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, p.file, { contentType: p.file.type || undefined, upsert: false })
      if (upErr) {
        notifications.show({ color: 'red', title: `Upload failed: ${p.file.name}`, message: upErr.message })
        continue
      }
      const { error: rowErr } = await supabase.from('documents').insert({
        title: p.title.trim() || stripExt(p.file.name),
        category,
        document_date: date || null,
        notes: notes.trim() || null,
        storage_path: path,
        file_name: p.file.name,
        mime_type: p.file.type || null,
        size_bytes: p.file.size,
      })
      if (rowErr) {
        await supabase.storage.from(BUCKET).remove([path])
        notifications.show({ color: 'red', title: `Could not save ${p.file.name}`, message: rowErr.message })
        continue
      }
      ok++
    }
    setBusy(false)
    if (ok) {
      notifications.show({ color: 'teal', message: `Uploaded ${ok} file${ok === 1 ? '' : 's'}` })
      reset()
      onUploaded()
      onClose()
    }
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Upload documents" size="lg">
      <Stack>
        <Dropzone
          onDrop={(dropped) =>
            setFiles((cur) => [...cur, ...dropped.map((file) => ({ file, title: stripExt(file.name) }))])
          }
          onReject={(rej) =>
            notifications.show({ color: 'red', message: `${rej.length} file(s) rejected (max 50 MB each)` })
          }
          maxSize={MAX_BYTES}
        >
          <Group justify="center" gap="md" mih={110} style={{ pointerEvents: 'none' }}>
            <Dropzone.Accept>
              <IconUpload size={40} color="var(--mantine-color-teal-6)" />
            </Dropzone.Accept>
            <Dropzone.Reject>
              <IconX size={40} color="var(--mantine-color-red-6)" />
            </Dropzone.Reject>
            <Dropzone.Idle>
              <IconFile size={40} color="var(--mantine-color-dimmed)" />
            </Dropzone.Idle>
            <div>
              <Text size="lg">Drop files here or click to choose</Text>
              <Text size="sm" c="dimmed">
                PDFs, photos, lab reports, research papers. Up to 50 MB each.
              </Text>
            </div>
          </Group>
        </Dropzone>

        {files.map((p, i) => (
          <Paper key={i} withBorder p="xs" radius="md">
            <Group gap="xs" wrap="nowrap">
              <TextInput
                style={{ flex: 1 }}
                size="xs"
                label={`${p.file.name} · ${fmtBytes(p.file.size)}`}
                value={p.title}
                onChange={(e) => {
                  const title = e.currentTarget.value
                  setFiles((cur) => cur.map((x, j) => (j === i ? { ...x, title } : x)))
                }}
              />
              <CloseButton
                aria-label="Remove"
                onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
              />
            </Group>
          </Paper>
        ))}

        <Group grow align="flex-start">
          <Select
            label="Category"
            data={Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }))}
            value={category}
            onChange={(v) => v && setCategory(v as DocumentCategory)}
            allowDeselect={false}
          />
          <TextInput label="Date of record" type="date" value={date} onChange={(e) => setDate(e.currentTarget.value)} />
        </Group>
        <Textarea
          label="Notes"
          placeholder="Context for each other and for the AI, e.g. 'Recheck after starting Vetmedin'"
          autosize
          minRows={2}
          value={notes}
          onChange={(e) => setNotes(e.currentTarget.value)}
        />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={upload} loading={busy} disabled={!files.length} leftSection={<IconUpload size={16} />}>
            Upload {files.length || ''}
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
