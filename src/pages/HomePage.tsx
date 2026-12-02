import { Badge, Button, Card, Grid, Group, Loader, SimpleGrid, Stack, Text, Title, Anchor } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconFlask, IconNotebook, IconSparkles, IconStethoscope, IconUpload } from '@tabler/icons-react'
import { Link, useNavigate } from 'react-router-dom'
import { UploadModal } from '../components/UploadModal'
import { openDocument } from '../lib/documents'
import { ageText, fmtDate, labFlag, weightText } from '../lib/format'
import { supabase } from '../lib/supabase'
import { CATEGORY_COLORS, CATEGORY_LABELS, type DocumentRow, type LabResult, type Note, type PetProfile } from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'

export function HomePage() {
  const [opened, { open, close }] = useDisclosure()
  const navigate = useNavigate()
  const { data, loading, reload } = useAsync(async () => {
    const [profile, docs, labs, notes] = await Promise.all([
      supabase.from('pet_profile').select('*').limit(1).maybeSingle(),
      supabase.from('documents').select('*').order('created_at', { ascending: false }).limit(6),
      supabase.from('lab_results').select('*').order('collected_on', { ascending: false }),
      supabase.from('notes').select('*').order('note_date', { ascending: false }).limit(4),
    ])
    return {
      profile: unwrap(profile) as PetProfile | null,
      docs: unwrap(docs) as DocumentRow[],
      labs: unwrap(labs) as LabResult[],
      notes: unwrap(notes) as Note[],
    }
  })

  if (loading && !data) return <Loader />
  const name = data?.profile?.name ?? 'Goose'
  // Most recent result for each test (labs are sorted newest first), then keep the abnormal ones.
  const latestByTest = new Map<string, LabResult>()
  for (const l of data?.labs ?? []) {
    const k = l.analyte.trim().toLowerCase()
    if (!latestByTest.has(k)) latestByTest.set(k, l)
  }
  const latestLabDate = data?.labs[0]?.collected_on
  const flagged = [...latestByTest.values()]
    .filter((l) => ['high', 'low'].includes(labFlag(l) ?? ''))
    .sort((a, b) => b.collected_on.localeCompare(a.collected_on) || a.analyte.localeCompare(b.analyte))

  return (
    <Stack>
      <Card withBorder radius="md" p="lg">
        <Group justify="space-between" wrap="wrap">
          <div>
            <Title order={2}>{name}</Title>
            <Text c="dimmed" size="sm">
              {[ageText(data?.profile?.birth_date), weightText(data?.profile?.weight_kg)].filter(Boolean).join(' · ')}
            </Text>
            {data?.profile?.breed ? (
              <Text c="dimmed" size="sm" lineClamp={1}>
                {data.profile.breed}
              </Text>
            ) : (
              <Anchor component={Link} to="/profile" size="sm">
                Add his breed, diagnoses and medications so the AI has context
              </Anchor>
            )}
          </div>
          <SimpleGrid cols={2} spacing="xs" style={{ flex: '1 1 280px', maxWidth: 420 }}>
            <Button
              style={{ gridColumn: 'span 2' }}
              variant="light"
              leftSection={<IconStethoscope size={16} />}
              onClick={() => navigate('/summary')}
            >
              Vet visit summary
            </Button>
            <Button variant="default" leftSection={<IconUpload size={16} />} onClick={open}>
              Upload
            </Button>
            <Button leftSection={<IconSparkles size={16} />} onClick={() => navigate('/research')}>
              Ask AI
            </Button>
          </SimpleGrid>
        </Group>
      </Card>

      <Grid>
        <Grid.Col span={{ base: 12, md: 6 }}>
          <Card withBorder radius="md" h="100%">
            <Group justify="space-between" mb="sm">
              <Group gap="xs">
                <IconFlask size={18} />
                <Text fw={600}>Out-of-range labs</Text>
              </Group>
              <Anchor component={Link} to="/labs" size="sm">
                All labs
              </Anchor>
            </Group>
            {!latestLabDate ? (
              <Text size="sm" c="dimmed">
                No lab results yet.
              </Text>
            ) : flagged.length === 0 ? (
              <Text size="sm">The latest result for every test is within its reference range.</Text>
            ) : (
              <Stack gap={6}>
                {flagged.map((l) => (
                  <Group key={l.id} justify="space-between" wrap="nowrap">
                    <div>
                      <Text size="sm">{l.analyte}</Text>
                      <Text size="xs" c="dimmed">
                        {fmtDate(l.collected_on)} · range {l.ref_low ?? ''}–{l.ref_high ?? ''}
                      </Text>
                    </div>
                    <Group gap={6}>
                      <Text size="sm">
                        {l.value} {l.unit}
                      </Text>
                      <Badge size="xs" color={labFlag(l) === 'high' ? 'red' : 'blue'} variant="light">
                        {labFlag(l)}
                      </Badge>
                    </Group>
                  </Group>
                ))}
              </Stack>
            )}
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 6 }}>
          <Card withBorder radius="md" h="100%">
            <Group justify="space-between" mb="sm">
              <Group gap="xs">
                <IconNotebook size={18} />
                <Text fw={600}>Recent notes</Text>
              </Group>
              <Anchor component={Link} to="/notes" size="sm">
                All notes
              </Anchor>
            </Group>
            {data?.notes.length ? (
              <Stack gap={6}>
                {data.notes.map((n) => (
                  <div key={n.id}>
                    <Text size="sm" fw={500}>
                      {n.title}
                    </Text>
                    <Text size="xs" c="dimmed" lineClamp={1}>
                      {fmtDate(n.note_date)} · {n.body}
                    </Text>
                  </div>
                ))}
              </Stack>
            ) : (
              <Text size="sm" c="dimmed">
                No notes yet.
              </Text>
            )}
          </Card>
        </Grid.Col>
      </Grid>

      <Card withBorder radius="md">
        <Group justify="space-between" mb="sm">
          <Text fw={600}>Recently added documents</Text>
          <Anchor component={Link} to="/documents" size="sm">
            All documents
          </Anchor>
        </Group>
        {data?.docs.length ? (
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
            {data.docs.map((d) => (
              <Card key={d.id} withBorder radius="md" p="sm" style={{ cursor: 'pointer' }} onClick={() => openDocument(d)}>
                <Badge size="xs" variant="light" color={CATEGORY_COLORS[d.category]} mb={4}>
                  {CATEGORY_LABELS[d.category]}
                </Badge>
                <Text size="sm" fw={500} lineClamp={2}>
                  {d.title}
                </Text>
                <Text size="xs" c="dimmed">
                  {fmtDate(d.document_date ?? d.created_at)}
                </Text>
              </Card>
            ))}
          </SimpleGrid>
        ) : (
          <Text size="sm" c="dimmed">
            Nothing uploaded yet.
          </Text>
        )}
      </Card>
      <UploadModal opened={opened} onClose={close} onUploaded={reload} />
    </Stack>
  )
}
