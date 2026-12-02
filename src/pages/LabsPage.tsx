import { LoadError } from '../components/LoadError'
import { LineChart } from '@mantine/charts'
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Drawer,
  Grid,
  Group,
  Loader,
  ScrollArea,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core'
import { useDisclosure, useMediaQuery } from '@mantine/hooks'
import { modals } from '@mantine/modals'
import { IconPlus, IconSearch, IconSparkles, IconTrash } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LabEntryModal } from '../components/LabEntryModal'
import { PageHeader } from '../components/PageHeader'
import { fmtDate, labFlag, type LabFlag } from '../lib/format'
import { showError } from '../lib/errors'
import { supabase } from '../lib/supabase'
import type { DocumentRow, LabResult } from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'

const flagColor: Record<Exclude<LabFlag, null>, string> = { low: 'blue', high: 'red', normal: 'teal' }

function FlagBadge({ flag }: { flag: LabFlag }) {
  if (!flag) return null
  return (
    <Badge size="xs" variant="light" color={flagColor[flag]}>
      {flag === 'normal' ? 'in range' : flag}
    </Badge>
  )
}

export function LabsPage() {
  const [opened, { open, close }] = useDisclosure()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const navigate = useNavigate()
  const isMobile = useMediaQuery('(max-width: 62em)') ?? false
  const [drawerOpen, setDrawerOpen] = useState(false)

  const { data, loading, error, reload } = useAsync(async () => {
    const [labs, docs] = await Promise.all([
      supabase.from('lab_results').select('*').order('collected_on', { ascending: true }),
      supabase.from('documents').select('*').order('created_at', { ascending: false }),
    ])
    return { labs: unwrap(labs) as LabResult[], docs: unwrap(docs) as DocumentRow[] }
  })

  // Group by analyte (case-insensitive) with latest value first in the list.
  const groups = useMemo(() => {
    const map = new Map<string, LabResult[]>()
    for (const l of data?.labs ?? []) {
      const k = l.analyte.trim().toLowerCase()
      map.set(k, [...(map.get(k) ?? []), l])
    }
    const q = query.trim().toLowerCase()
    return [...map.entries()]
      .map(([key, results]) => ({ key, name: results[results.length - 1].analyte, results, latest: results[results.length - 1] }))
      .filter((g) => !q || g.key.includes(q) || (g.latest.panel ?? '').toLowerCase().includes(q))
      .sort((a, b) => {
        // Out-of-range first, then alphabetical.
        const fa = labFlag(a.latest) === 'high' || labFlag(a.latest) === 'low' ? 0 : 1
        const fb = labFlag(b.latest) === 'high' || labFlag(b.latest) === 'low' ? 0 : 1
        return fa - fb || a.name.localeCompare(b.name)
      })
  }, [data, query])

  const active = groups.find((g) => g.key === selected) ?? groups[0]

  function remove(l: LabResult) {
    modals.openConfirmModal({
      title: 'Delete this result?',
      children: <Text size="sm">{l.analyte} on {fmtDate(l.collected_on)}</Text>,
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        const { error } = await supabase.from('lab_results').delete().eq('id', l.id)
        if (error) showError(error, 'Not deleted')
        reload()
      },
    })
  }

  const chartData = (active?.results ?? [])
    .filter((r) => r.value != null)
    .map((r) => ({ date: fmtDate(r.collected_on), value: r.value as number }))
  const ref = active?.latest

  const detail = (
    <>
            {active && (
              <Card withBorder radius="md">
                <Group justify="space-between" mb="sm">
                  <div>
                    <Title order={4}>{active.name}</Title>
                    <Text size="xs" c="dimmed">
                      Reference range: {ref?.ref_low ?? '?'} – {ref?.ref_high ?? '?'} {ref?.unit}
                    </Text>
                  </div>
                  <Button
                    size="xs"
                    variant="light"
                    leftSection={<IconSparkles size={14} />}
                    onClick={() =>
                      navigate(
                        '/research?q=' +
                          encodeURIComponent(
                            `Goose's ${active.name} has these values over time. What could explain this trend, what does the veterinary literature say, and what should we ask the vet?`,
                          ),
                      )
                    }
                  >
                    Research this trend
                  </Button>
                </Group>
                {chartData.length > 1 ? (
                  <LineChart
                    h={260}
                    data={chartData}
                    dataKey="date"
                    series={[{ name: 'value', label: active.name, color: 'teal.6' }]}
                    curveType="linear"
                    referenceLines={[
                      ...(ref?.ref_low != null ? [{ y: ref.ref_low, label: 'Low', color: 'blue.4' }] : []),
                      ...(ref?.ref_high != null ? [{ y: ref.ref_high, label: 'High', color: 'red.4' }] : []),
                    ]}
                    withDots
                    yAxisProps={{ domain: ['auto', 'auto'] }}
                  />
                ) : (
                  <Text size="sm" c="dimmed" py="md">
                    Add a second date to see a trend line.
                  </Text>
                )}
                <Table.ScrollContainer minWidth={360} mt="md">
                  <Table verticalSpacing="xs">
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Date</Table.Th>
                        <Table.Th>Value</Table.Th>
                        <Table.Th>Range</Table.Th>
                        <Table.Th>Panel</Table.Th>
                        <Table.Th />
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {[...active.results].reverse().map((r) => (
                        <Table.Tr key={r.id}>
                          <Table.Td>{fmtDate(r.collected_on)}</Table.Td>
                          <Table.Td>
                            <Group gap={6}>
                              <Text size="sm">
                                {r.value ?? r.value_text} {r.unit}
                              </Text>
                              <FlagBadge flag={labFlag(r)} />
                            </Group>
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm" c="dimmed">
                              {r.ref_low ?? ''}–{r.ref_high ?? ''}
                            </Text>
                          </Table.Td>
                          <Table.Td>{r.panel}</Table.Td>
                          <Table.Td>
                            <ActionIcon variant="subtle" color="gray" aria-label="Delete" onClick={() => remove(r)}>
                              <IconTrash size={14} />
                            </ActionIcon>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              </Card>
            )}
    </>
  )

  return (
    <>
      <PageHeader
        title="Lab results"
        description="Every value over time, so trends are easy to spot and the AI can use them."
        actions={
          <>
            <Button
              variant="light"
              leftSection={<IconSparkles size={16} />}
              onClick={() => navigate('/research?q=' + encodeURIComponent('Review all of Goose’s lab results and trends. What stands out, what could explain it, and what should we ask the vet?'))}
            >
              Ask AI about labs
            </Button>
            <Button leftSection={<IconPlus size={16} />} onClick={open}>
              Add results
            </Button>
          </>
        }
      />
      {loading && !data ? (
        <Group justify="center" p="xl">
          <Loader />
        </Group>
      ) : error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : groups.length === 0 && !query ? (
        <Card withBorder radius="md" p="xl">
          <Text c="dimmed" ta="center">
            No lab results yet. Add values from a lab report to start tracking trends.
          </Text>
        </Card>
      ) : (
        <Grid>
          <Grid.Col span={{ base: 12, md: 4 }}>
            <Card withBorder radius="md" p="xs">
              <TextInput
                mb="xs"
                placeholder="Filter tests"
                leftSection={<IconSearch size={16} />}
                value={query}
                onChange={(e) => setQuery(e.currentTarget.value)}
              />
              <ScrollArea.Autosize mah={isMobile ? undefined : 560}>
                <Stack gap={2}>
                  {groups.map((g) => (
                    <UnstyledButton
                      key={g.key}
                      onClick={() => {
                        setSelected(g.key)
                        if (isMobile) setDrawerOpen(true)
                      }}
                      p="xs"
                      style={{
                        borderRadius: 8,
                        background: !isMobile && g.key === active?.key ? 'var(--mantine-color-teal-0)' : undefined,
                      }}
                    >
                      <Group justify="space-between" wrap="nowrap">
                        <div>
                          <Text size="sm" fw={500}>
                            {g.name}
                          </Text>
                          <Text size="xs" c="dimmed">
                            {g.latest.panel ?? '—'} · {g.results.length} result{g.results.length === 1 ? '' : 's'}
                          </Text>
                        </div>
                        <Stack gap={0} align="flex-end">
                          <Text size="sm">
                            {g.latest.value ?? g.latest.value_text} {g.latest.unit}
                          </Text>
                          <FlagBadge flag={labFlag(g.latest)} />
                        </Stack>
                      </Group>
                    </UnstyledButton>
                  ))}
                </Stack>
              </ScrollArea.Autosize>
            </Card>
          </Grid.Col>
          {!isMobile && <Grid.Col span={{ base: 12, md: 8 }}>{detail}</Grid.Col>}
        </Grid>
      )}
      <Drawer
        opened={isMobile && drawerOpen}
        onClose={() => setDrawerOpen(false)}
        position="bottom"
        size="92%"
        title={active?.name}
        styles={{ body: { paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' } }}
      >
        {detail}
      </Drawer>
      <LabEntryModal opened={opened} onClose={close} onSaved={reload} documents={data?.docs ?? []} />
    </>
  )
}
