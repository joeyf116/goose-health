import { LoadError } from '../components/LoadError'
import { Alert, Anchor, Button, Card, Grid, Group, Loader, NumberInput, Stack, Text, TextInput, Textarea } from '@mantine/core'
import { Link } from 'react-router-dom'
import { notifications } from '@mantine/notifications'
import { useEffect, useState } from 'react'
import { PageHeader } from '../components/PageHeader'
import { fmtDate, KG_TO_LB } from '../lib/format'
import { showError } from '../lib/errors'
import { supabase } from '../lib/supabase'
import type { PetProfile } from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'

export function ProfilePage() {
  const { data, loading, error, reload } = useAsync(async () =>
    unwrap(await supabase.from('pet_profile').select('*').limit(1).maybeSingle()) as PetProfile | null,
  )
  const [form, setForm] = useState<Partial<PetProfile>>({})
  const [saving, setSaving] = useState(false)
  // Unsaved typing is never overwritten by a background refresh.
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (data && !dirty) setForm(data)
  }, [data, dirty])

  const field = (key: keyof PetProfile) => ({
    value: (form[key] as string | null) ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = e.currentTarget.value
      setForm((f) => ({ ...f, [key]: value }))
      setDirty(true)
    },
  })

  async function save() {
    setSaving(true)
    const payload = {
      name: form.name || 'Goose',
      breed: form.breed || null,
      sex: form.sex || null,
      birth_date: form.birth_date || null,
      weight_kg: form.weight_kg ?? null,
      conditions: form.conditions || null,
      allergies: form.allergies || null,
      vet_contacts: form.vet_contacts || null,
      summary: form.summary || null,
    }
    const res = data?.id
      ? await supabase.from('pet_profile').update(payload).eq('id', data.id)
      : await supabase.from('pet_profile').insert(payload)
    setSaving(false)
    if (res.error) showError(res.error)
    else {
      setDirty(false)
      notifications.show({ color: 'teal', message: 'Profile saved' })
      reload()
    }
  }

  if (loading && !data) return <Loader />
  if (error && !data) return <LoadError error={error} onRetry={reload} />

  return (
    <>
      <PageHeader
        title={`${form.name || 'Goose'}'s profile`}
        description="The AI reads this before every answer, so keep his diagnoses current."
      />
      <Card withBorder radius="md">
        <Stack>
          <Grid>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <TextInput label="Name" {...field('name')} />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <TextInput label="Breed" {...field('breed')} />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <TextInput label="Sex / neutered" placeholder="Male, neutered" {...field('sex')} />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <TextInput label="Birth date" type="date" {...field('birth_date')} />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <NumberInput
                label="Weight (lbs)"
                decimalScale={1}
                min={0}
                value={form.weight_kg != null ? Math.round(form.weight_kg * KG_TO_LB * 10) / 10 : ''}
                onChange={(v) => {
                  setForm((f) => ({ ...f, weight_kg: v === '' ? null : Number(v) / KG_TO_LB }))
                  setDirty(true)
                }}
              />
            </Grid.Col>
          </Grid>
          <Textarea label="Conditions / diagnoses" autosize minRows={2} {...field('conditions')} />
          <Alert variant="light" color="teal" p="xs">
            <Text size="sm">
              His current food and medications are kept on{' '}
              <Anchor component={Link} to="/care" size="sm">
                Diet &amp; meds
              </Anchor>
              , with a history of every change.
            </Text>
          </Alert>
          <Textarea label="Allergies & sensitivities" autosize minRows={1} {...field('allergies')} />
          <Textarea label="Vets & specialists" autosize minRows={2} {...field('vet_contacts')} />
          <Textarea
            label="History & summary"
            description="A running summary of how things have gone. The AI always sees this."
            autosize
            minRows={4}
            {...field('summary')}
          />
          <Group justify="space-between">
            <Text size="xs" c="dimmed">
              {data?.updated_at ? `Last updated ${fmtDate(data.updated_at)}` : ''}
            </Text>
            <Button onClick={save} loading={saving}>
              Save profile
            </Button>
          </Group>
        </Stack>
      </Card>
    </>
  )
}
