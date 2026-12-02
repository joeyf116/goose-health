import { Button, Group, Modal, NumberInput, Select, SimpleGrid, Stack, TextInput, Textarea } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  CARE_CATEGORY_LABELS,
  CARE_TIMING_LABELS,
  type CareCategory,
  type CareItem,
  type CareTiming,
} from '../lib/types'

const opts = <T extends string>(labels: Record<T, string>) =>
  (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }))

export function CareItemModal({
  item,
  defaultCategory,
  opened,
  onClose,
  onSaved,
}: {
  item: CareItem | null
  defaultCategory: CareCategory
  opened: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState<Partial<CareItem>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (opened) setForm(item ?? { category: defaultCategory, timing: defaultCategory === 'preventive' ? 'interval' : 'daily', status: 'active' })
  }, [opened, item, defaultCategory])

  const text = (key: keyof CareItem) => ({
    value: (form[key] as string | null) ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const v = e.currentTarget.value
      setForm((f) => ({ ...f, [key]: v }))
    },
  })

  async function save() {
    if (!form.name?.trim()) return
    setSaving(true)
    const payload = {
      category: form.category,
      name: form.name.trim(),
      amount: form.amount?.trim() || null,
      timing: form.timing,
      interval_days: form.timing === 'interval' ? form.interval_days ?? null : null,
      last_given: form.last_given || null,
      purpose: form.purpose?.trim() || null,
      instructions: form.instructions?.trim() || null,
      status: form.status ?? 'active',
      started_on: form.started_on || null,
      stopped_on: form.status === 'stopped' ? form.stopped_on || new Date().toISOString().slice(0, 10) : null,
      sort_order: form.sort_order ?? 500,
    }
    const res = item
      ? await supabase.from('care_items').update(payload).eq('id', item.id)
      : await supabase.from('care_items').insert(payload)
    setSaving(false)
    if (res.error) {
      notifications.show({ color: 'red', message: res.error.message })
      return
    }
    onSaved()
    onClose()
  }

  return (
    <Modal opened={opened} onClose={onClose} title={item ? `Edit ${item.name}` : 'Add to the plan'} size="lg">
      <Stack>
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Select
            label="Type"
            data={opts(CARE_CATEGORY_LABELS)}
            value={form.category ?? null}
            onChange={(v) => v && setForm((f) => ({ ...f, category: v as CareCategory }))}
            allowDeselect={false}
          />
          <TextInput label="Name" required placeholder="Carprofen" {...text('name')} />
          <TextInput label="Amount / dose" placeholder="75 mg, 1 packet, 8.8 oz…" {...text('amount')} />
          <Select
            label="When"
            data={opts(CARE_TIMING_LABELS)}
            value={form.timing ?? null}
            onChange={(v) => v && setForm((f) => ({ ...f, timing: v as CareTiming }))}
            allowDeselect={false}
          />
          {form.timing === 'interval' && (
            <>
              <NumberInput
                label="Every (days)"
                min={1}
                value={form.interval_days ?? ''}
                onChange={(v) => setForm((f) => ({ ...f, interval_days: v === '' ? null : Number(v) }))}
              />
              <TextInput label="Last given" type="date" {...text('last_given')} />
            </>
          )}
          <TextInput label="What it's for" {...text('purpose')} />
          <Select
            label="Status"
            data={[
              { value: 'active', label: 'Active' },
              { value: 'paused', label: 'Paused' },
              { value: 'stopped', label: 'Stopped' },
            ]}
            value={form.status ?? 'active'}
            onChange={(v) => v && setForm((f) => ({ ...f, status: v as CareItem['status'] }))}
            allowDeselect={false}
          />
          <TextInput label="Started on" type="date" {...text('started_on')} />
          {form.status === 'stopped' && <TextInput label="Stopped on" type="date" {...text('stopped_on')} />}
        </SimpleGrid>
        <Textarea label="Instructions & notes" autosize minRows={2} {...text('instructions')} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!form.name?.trim()}>
            Save
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
