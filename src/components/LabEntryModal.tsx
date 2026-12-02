import { ActionIcon, Button, Group, Modal, Select, Stack, Table, TextInput, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconPlus, IconTrash } from '@tabler/icons-react'
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { today } from '../lib/format'
import type { DocumentRow } from '../lib/types'

interface Row {
  analyte: string
  value: string
  unit: string
  ref_low: string
  ref_high: string
}

const blank = (): Row => ({ analyte: '', value: '', unit: '', ref_low: '', ref_high: '' })
const num = (s: string) => {
  const n = Number(s.trim())
  return s.trim() !== '' && Number.isFinite(n) ? n : null
}

export function LabEntryModal({
  opened,
  onClose,
  onSaved,
  documents,
}: {
  opened: boolean
  onClose: () => void
  onSaved: () => void
  documents: DocumentRow[]
}) {
  const [date, setDate] = useState(today())
  const [panel, setPanel] = useState('')
  const [documentId, setDocumentId] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[]>([blank(), blank(), blank()])
  const [busy, setBusy] = useState(false)

  const set = (i: number, key: keyof Row, v: string) =>
    setRows((cur) => cur.map((r, j) => (j === i ? { ...r, [key]: v } : r)))

  async function save() {
    const payload = rows
      .filter((r) => r.analyte.trim() && r.value.trim())
      .map((r) => ({
        collected_on: date,
        panel: panel.trim() || null,
        document_id: documentId,
        analyte: r.analyte.trim(),
        value: num(r.value),
        value_text: num(r.value) == null ? r.value.trim() : null,
        unit: r.unit.trim() || null,
        ref_low: num(r.ref_low),
        ref_high: num(r.ref_high),
      }))
    if (!payload.length) return
    setBusy(true)
    const { error } = await supabase.from('lab_results').insert(payload)
    setBusy(false)
    if (error) {
      notifications.show({ color: 'red', message: error.message })
      return
    }
    notifications.show({ color: 'teal', message: `Saved ${payload.length} result${payload.length === 1 ? '' : 's'}` })
    setRows([blank(), blank(), blank()])
    onSaved()
    onClose()
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Add lab results" size="xl">
      <Stack>
        <Group grow align="flex-start">
          <TextInput label="Collected on" type="date" required value={date} onChange={(e) => setDate(e.currentTarget.value)} />
          <TextInput label="Panel" placeholder="Chemistry, CBC, UA…" value={panel} onChange={(e) => setPanel(e.currentTarget.value)} />
          <Select
            label="From document"
            placeholder="Optional"
            clearable
            searchable
            data={documents.map((d) => ({ value: d.id, label: d.title }))}
            value={documentId}
            onChange={setDocumentId}
          />
        </Group>
        <Text size="xs" c="dimmed">
          Enter the value as printed. Use the lab's reference range so flags and trends match the report.
        </Text>
        <Table.ScrollContainer minWidth={600}>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Test</Table.Th>
                <Table.Th>Value</Table.Th>
                <Table.Th>Unit</Table.Th>
                <Table.Th>Ref low</Table.Th>
                <Table.Th>Ref high</Table.Th>
                <Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((r, i) => (
                <Table.Tr key={i}>
                  <Table.Td>
                    <TextInput size="xs" placeholder="ALT" value={r.analyte} onChange={(e) => set(i, 'analyte', e.currentTarget.value)} />
                  </Table.Td>
                  <Table.Td>
                    <TextInput size="xs" value={r.value} onChange={(e) => set(i, 'value', e.currentTarget.value)} />
                  </Table.Td>
                  <Table.Td>
                    <TextInput size="xs" placeholder="U/L" value={r.unit} onChange={(e) => set(i, 'unit', e.currentTarget.value)} />
                  </Table.Td>
                  <Table.Td>
                    <TextInput size="xs" value={r.ref_low} onChange={(e) => set(i, 'ref_low', e.currentTarget.value)} />
                  </Table.Td>
                  <Table.Td>
                    <TextInput size="xs" value={r.ref_high} onChange={(e) => set(i, 'ref_high', e.currentTarget.value)} />
                  </Table.Td>
                  <Table.Td>
                    <ActionIcon variant="subtle" color="gray" aria-label="Remove row" onClick={() => setRows((c) => c.filter((_, j) => j !== i))}>
                      <IconTrash size={14} />
                    </ActionIcon>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        <Group justify="space-between">
          <Button variant="subtle" leftSection={<IconPlus size={14} />} onClick={() => setRows((c) => [...c, blank()])}>
            Add row
          </Button>
          <Group>
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={save} loading={busy}>
              Save results
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  )
}
