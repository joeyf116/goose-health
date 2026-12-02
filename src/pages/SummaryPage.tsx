import { LoadError } from '../components/LoadError'
import { testKey } from '../lib/labs'
import { Alert, Badge, Box, Button, Card, Collapse, Divider, Group, Loader, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { IconArrowRight, IconPrinter } from '@tabler/icons-react'
import dayjs from 'dayjs'
import type { ReactNode } from 'react'
import { nextDue } from '../lib/care'
import { ageText, fmtDate, labFlag, weightText } from '../lib/format'
import { supabase } from '../lib/supabase'
import {
  CARE_TIMING_LABELS,
  INTAKE_COLORS,
  INTAKE_LABELS,
  type CareItem,
  type CarePlan,
  type FeedingLog,
  type LabResult,
  type PetProfile,
} from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'

/** Split the profile's conditions text into the ACTIVE part and the rest. */
function splitConditions(text: string | null) {
  if (!text) return { active: '', history: '' }
  const i = text.search(/\n\s*HISTORY\b/i)
  if (i < 0) return { active: text.trim(), history: '' }
  return { active: text.slice(0, i).trim(), history: text.slice(i).trim() }
}

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <Card withBorder radius="md" className="print-avoid-break">
      <Group justify="space-between" mb="xs">
        <Title order={3} size="h4">
          {title}
        </Title>
        {right}
      </Group>
      {children}
    </Card>
  )
}

function Pre({ children }: { children: string }) {
  return (
    <Text size="md" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
      {children}
    </Text>
  )
}

const flagBadge = (l: LabResult) => {
  const f = labFlag(l)
  if (f === 'high') return <Badge color="red">High</Badge>
  if (f === 'low') return <Badge color="blue">Low</Badge>
  return null
}

export function SummaryPage() {
  const [showAllLabs, { toggle: toggleLabs }] = useDisclosure()
  const [showHistory, { toggle: toggleHistory }] = useDisclosure()
  const { data, loading, error, reload } = useAsync(async () => {
    const [profile, care, plan, labs, feeding] = await Promise.all([
      supabase.from('pet_profile').select('*').limit(1).maybeSingle(),
      supabase.from('care_items').select('*').neq('status', 'stopped').order('sort_order'),
      supabase.from('care_plan').select('*').maybeSingle(),
      supabase.from('lab_results').select('*').order('collected_on', { ascending: false }),
      supabase
        .from('feeding_logs')
        .select('*')
        .gte('log_date', dayjs().subtract(6, 'day').format('YYYY-MM-DD'))
        .order('log_date', { ascending: false }),
    ])
    return {
      profile: unwrap(profile) as PetProfile | null,
      care: unwrap(care) as CareItem[],
      plan: unwrap(plan) as CarePlan | null,
      labs: unwrap(labs) as LabResult[],
      feeding: unwrap(feeding) as FeedingLog[],
    }
  })

  if (loading && !data) return <Loader />
  if (!data) return <LoadError error={error ?? 'Could not load.'} onRetry={reload} />
  const { profile, care, plan, labs, feeding } = data

  // Per test: newest first.
  const byTest = new Map<string, LabResult[]>()
  for (const l of labs) {
    const k = testKey(l.analyte)
    byTest.set(k, [...(byTest.get(k) ?? []), l])
  }
  const tests = [...byTest.values()].filter((r) => r[0].value != null)
  const abnormal = tests
    .filter((r) => ['high', 'low'].includes(labFlag(r[0]) ?? ''))
    .sort((a, b) => b[0].collected_on.localeCompare(a[0].collected_on) || a[0].analyte.localeCompare(b[0].analyte))
  const normal = tests.filter((r) => !abnormal.includes(r)).sort((a, b) => a[0].analyte.localeCompare(b[0].analyte))

  const meds = care
    .filter((c) => ['medication', 'supplement'].includes(c.category))
    .sort((a, b) => (a.category === b.category ? a.sort_order - b.sort_order : a.category === 'medication' ? -1 : 1))
  const preventives = care.filter((c) => c.category === 'preventive')
  const diet = care.filter((c) => ['feeding', 'food_addition'].includes(c.category))
  const { active, history } = splitConditions(profile?.conditions ?? null)

  const labRow = (r: LabResult[]) => {
    const latest = r[0]
    const trend = r.slice(0, 4).reverse()
    return (
      <Box key={latest.id} py={8} style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <div style={{ minWidth: 0 }}>
            <Text fw={700}>{latest.analyte}</Text>
            <Text size="sm" c="dimmed">
              Ref {latest.ref_low ?? '?'}–{latest.ref_high ?? '?'} {latest.unit}
            </Text>
          </div>
          <Group gap={6} wrap="nowrap">
            <Text fw={700} size="lg">
              {latest.value}
            </Text>
            <Text size="sm">{latest.unit}</Text>
            {flagBadge(latest)}
          </Group>
        </Group>
        {trend.length > 1 && (
          <Group gap={4} mt={2} wrap="wrap">
            {trend.map((t, i) => (
              <Group key={t.id} gap={4} wrap="nowrap">
                {i > 0 && <IconArrowRight size={12} color="var(--mantine-color-dimmed)" />}
                <Text size="sm" c={labFlag(t) === 'high' ? 'red.7' : labFlag(t) === 'low' ? 'blue.7' : undefined}>
                  {t.value}
                </Text>
                <Text size="xs" c="dimmed">
                  ({dayjs(t.collected_on).format('M/D/YY')})
                </Text>
              </Group>
            ))}
          </Group>
        )}
      </Box>
    )
  }

  return (
    <Stack maw={900} mx="auto" gap="md">
      <Card withBorder radius="md">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <div style={{ minWidth: 0 }}>
            <Title order={1} size="h2">
              {profile?.name ?? 'Goose'}
            </Title>
            <Text size="lg">
              {[ageText(profile?.birth_date), profile?.sex, weightText(profile?.weight_kg)].filter(Boolean).join(' · ')}
            </Text>
            {profile?.breed && (
              <Text c="dimmed" size="sm">
                {profile.breed}
              </Text>
            )}
            <Text c="dimmed" size="xs" mt={4}>
              Summary as of {dayjs().format('MMM D, YYYY')}
              {profile?.birth_date ? ` · DOB ${fmtDate(profile.birth_date)}` : ''}
            </Text>
          </div>
          <Button className="no-print" variant="default" size="xs" style={{ flexShrink: 0 }} leftSection={<IconPrinter size={14} />} onClick={() => window.print()}>
            Print
          </Button>
        </Group>
        {profile?.allergies && (
          <Alert color="orange" mt="sm" p="xs" title="Allergies">
            {profile.allergies}
          </Alert>
        )}
      </Card>

      <Section title="Current medications">
        {meds.map((m) => (
          <Box key={m.id} py={8} style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
            <Group gap={8} wrap="wrap">
              <Text fw={700} size="lg">
                {m.name}
              </Text>
              {m.amount && <Text size="lg">{m.amount}</Text>}
              {m.status === 'paused' && <Badge color="yellow">paused</Badge>}
            </Group>
            <Text size="sm" c="dimmed">
              {[CARE_TIMING_LABELS[m.timing], m.instructions, m.purpose].filter(Boolean).join(' · ')}
            </Text>
          </Box>
        ))}
        {preventives.length > 0 && (
          <>
            <Text fw={700} mt="sm" size="sm" c="dimmed" tt="uppercase">
              Preventives
            </Text>
            {preventives.map((p) => {
              const due = nextDue(p)
              return (
                <Group key={p.id} gap={8} py={4} wrap="wrap">
                  <Text fw={700}>{p.name}</Text>
                  <Text size="sm" c="dimmed">
                    last {fmtDate(p.last_given)}
                    {due ? ` · next ${fmtDate(due.format('YYYY-MM-DD'))}` : ''}
                  </Text>
                  {due && due.isBefore(dayjs(), 'day') && <Badge color="red">overdue</Badge>}
                </Group>
              )
            })}
          </>
        )}
      </Section>

      <Section title={`Abnormal labs (${abnormal.length})`} right={<Text size="xs" c="dimmed">latest result per test</Text>}>
        {abnormal.length ? abnormal.map(labRow) : <Text>All latest results are within range.</Text>}
        <Button variant="subtle" size="xs" mt="xs" className="no-print" onClick={toggleLabs}>
          {showAllLabs ? 'Hide' : 'Show'} in-range tests ({normal.length})
        </Button>
        <Collapse expanded={showAllLabs}>{normal.map(labRow)}</Collapse>
      </Section>

      {active && (
        <Section title="Active problems">
          <Pre>{active.replace(/^ACTIVE[^\n]*\n?/i, '')}</Pre>
          {history && (
            <>
              <Button variant="subtle" size="xs" mt="xs" className="no-print" onClick={toggleHistory}>
                {showHistory ? 'Hide' : 'Show'} history
              </Button>
              <Collapse expanded={showHistory}>
                <Divider my="xs" />
                <Pre>{history}</Pre>
              </Collapse>
            </>
          )}
        </Section>
      )}

      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <Section title="Diet">
          {diet.map((d) => (
            <Box key={d.id} py={4}>
              <Text fw={700}>{d.name}</Text>
              <Text size="sm">{[d.amount, d.instructions].filter(Boolean).join(' · ')}</Text>
            </Box>
          ))}
          {plan?.diet_notes && (
            <Text size="sm" mt="xs" style={{ whiteSpace: 'pre-wrap' }}>
              {plan.diet_notes}
            </Text>
          )}
        </Section>
        <Section title="Appetite, last 7 days">
          {feeding.length === 0 ? (
            <Text size="sm" c="dimmed">
              No feedings logged this week.
            </Text>
          ) : (
            [...new Set(feeding.map((f) => f.log_date))].map((date) => (
              <Box key={date} py={4}>
                <Text size="sm" fw={600}>
                  {dayjs(date).format('ddd M/D')}
                </Text>
                <Group gap={4} wrap="wrap">
                  {feeding
                    .filter((f) => f.log_date === date)
                    .map((f) => (
                      <Badge key={f.id} variant="light" color={f.intake ? INTAKE_COLORS[f.intake] : 'gray'}>
                        {f.meal}: {f.intake ? INTAKE_LABELS[f.intake] : '—'}
                        {f.substitution ? ' (subbed)' : ''}
                      </Badge>
                    ))}
                </Group>
              </Box>
            ))
          )}
        </Section>
      </SimpleGrid>

      {profile?.vet_contacts && (
        <Section title="Vets">
          <Pre>{profile.vet_contacts}</Pre>
        </Section>
      )}
    </Stack>
  )
}
