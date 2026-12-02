import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Card,
  Chip,
  Group,
  Loader,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
  Tooltip,
  UnstyledButton,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconChevronLeft, IconChevronRight, IconPencil, IconReplace } from '@tabler/icons-react'
import dayjs, { type Dayjs } from 'dayjs'
import { useEffect, useMemo, useState } from 'react'
import { loadFamily, personName } from '../lib/people'
import { supabase } from '../lib/supabase'
import {
  INTAKE_COLORS,
  INTAKE_LABELS,
  MEAL_LABELS,
  type FamilyMember,
  type FeedingLog,
  type Intake,
  type Meal,
} from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'

const DAY_MEALS: Meal[] = ['am', 'afternoon', 'pm', 'snack']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

type Draft = Pick<FeedingLog, 'intake' | 'amount_eaten' | 'substitution' | 'notes'>
const emptyDraft = (): Draft => ({ intake: null, amount_eaten: '', substitution: '', notes: '' })

export function FeedingCalendar({ planByMeal }: { planByMeal: Partial<Record<Meal, string>> }) {
  const [month, setMonth] = useState(() => dayjs().startOf('month'))
  const [day, setDay] = useState<Dayjs | null>(null)
  const [family, setFamily] = useState<FamilyMember[]>([])
  useEffect(() => {
    loadFamily().then(setFamily)
  }, [])

  const { data: logs, loading, reload } = useAsync(
    async () =>
      unwrap(
        await supabase
          .from('feeding_logs')
          .select('*')
          .gte('log_date', month.format('YYYY-MM-DD'))
          .lte('log_date', month.endOf('month').format('YYYY-MM-DD'))
          .order('log_date', { ascending: false }),
      ) as FeedingLog[],
    [month.format('YYYY-MM')],
  )

  const byDate = useMemo(() => {
    const m = new Map<string, FeedingLog[]>()
    for (const l of logs ?? []) m.set(l.log_date, [...(m.get(l.log_date) ?? []), l])
    return m
  }, [logs])

  const cells: (Dayjs | null)[] = []
  for (let i = 0; i < month.day(); i++) cells.push(null)
  for (let d = 0; d < month.daysInMonth(); d++) cells.push(month.add(d, 'day'))

  const daysWithLogs = [...byDate.keys()].sort().reverse()

  return (
    <Stack>
      <Card withBorder radius="md">
        <Group justify="space-between" mb="sm" wrap="nowrap">
          <Group gap={4} wrap="nowrap">
            <ActionIcon variant="default" onClick={() => setMonth((m) => m.subtract(1, 'month'))} aria-label="Previous month">
              <IconChevronLeft size={16} />
            </ActionIcon>
            <Title order={4} w={140} ta="center" style={{ whiteSpace: 'nowrap' }}>
              {month.format('MMMM YYYY')}
            </Title>
            <ActionIcon variant="default" onClick={() => setMonth((m) => m.add(1, 'month'))} aria-label="Next month">
              <IconChevronRight size={16} />
            </ActionIcon>
            {loading && <Loader size="xs" />}
          </Group>
          <Button size="xs" style={{ flexShrink: 0 }} onClick={() => setDay(dayjs().startOf('day'))}>
            Log today
          </Button>
        </Group>
        <SimpleGrid cols={7} spacing={4} verticalSpacing={4}>
          {WEEKDAYS.map((w) => (
            <Text key={w} size="xs" c="dimmed" ta="center" fw={600}>
              {w}
            </Text>
          ))}
          {cells.map((d, i) => {
            if (!d) return <Box key={`b${i}`} />
            const key = d.format('YYYY-MM-DD')
            const dayLogs = byDate.get(key) ?? []
            const isToday = d.isSame(dayjs(), 'day')
            const future = d.isAfter(dayjs(), 'day')
            return (
              <UnstyledButton
                key={key}
                onClick={() => setDay(d)}
                disabled={future}
                style={{
                  border: `1px solid ${isToday ? 'var(--mantine-color-teal-5)' : 'var(--mantine-color-gray-3)'}`,
                  borderRadius: 8,
                  minHeight: 56,
                  padding: 4,
                  opacity: future ? 0.4 : 1,
                  background: 'white',
                }}
              >
                <Text size="xs" fw={isToday ? 700 : 400}>
                  {d.date()}
                </Text>
                <Group gap={2} mt={4} wrap="nowrap">
                  {(['am', 'afternoon', 'pm'] as Meal[]).map((m) => {
                    const l = dayLogs.find((x) => x.meal === m)
                    return (
                      <Tooltip key={m} label={`${MEAL_LABELS[m]}: ${l?.intake ? INTAKE_LABELS[l.intake] : 'not logged'}`}>
                        <Box
                          w={8}
                          h={8}
                          style={{
                            borderRadius: 10,
                            background: l?.intake
                              ? `var(--mantine-color-${INTAKE_COLORS[l.intake]}-5)`
                              : 'var(--mantine-color-gray-2)',
                          }}
                        />
                      </Tooltip>
                    )
                  })}
                  {dayLogs.some((l) => l.substitution) && (
                    <Tooltip label="Food substituted">
                      <IconReplace size={10} color="var(--mantine-color-violet-6)" />
                    </Tooltip>
                  )}
                </Group>
              </UnstyledButton>
            )
          })}
        </SimpleGrid>
        <Group gap="md" mt="sm">
          {(Object.keys(INTAKE_LABELS) as Intake[]).map((k) => (
            <Group gap={4} key={k}>
              <Box w={10} h={10} style={{ borderRadius: 10, background: `var(--mantine-color-${INTAKE_COLORS[k]}-5)` }} />
              <Text size="xs" c="dimmed">
                {INTAKE_LABELS[k]}
              </Text>
            </Group>
          ))}
          <Text size="xs" c="dimmed">
            Dots: AM · Afternoon · PM
          </Text>
        </Group>
      </Card>

      <Card withBorder radius="md">
        <Title order={5} mb="sm">
          Log for {month.format('MMMM')}
        </Title>
        {daysWithLogs.length === 0 ? (
          <Text size="sm" c="dimmed">
            Nothing logged this month yet. Tap a day to record how he ate.
          </Text>
        ) : (
          <Stack gap="sm">
            {daysWithLogs.map((date) => (
              <div key={date}>
                <Group gap="xs" mb={4}>
                  <Text fw={600} size="sm">
                    {dayjs(date).format('ddd, MMM D')}
                  </Text>
                  <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Edit day" onClick={() => setDay(dayjs(date))}>
                    <IconPencil size={14} />
                  </ActionIcon>
                </Group>
                <Stack gap={2} pl="sm">
                  {DAY_MEALS.concat('day')
                    .map((m) => byDate.get(date)!.find((l) => l.meal === m))
                    .filter((l): l is FeedingLog => Boolean(l))
                    .map((l) => (
                      <Group key={l.id} gap={6} align="flex-start" wrap="nowrap">
                        <Text size="sm" w={80} c="dimmed">
                          {MEAL_LABELS[l.meal]}
                        </Text>
                        <Stack gap={0} style={{ flex: 1 }}>
                          <Group gap={6}>
                            {l.intake && (
                              <Badge size="xs" variant="light" color={INTAKE_COLORS[l.intake]}>
                                {INTAKE_LABELS[l.intake]}
                              </Badge>
                            )}
                            {l.amount_eaten && <Text size="sm">{l.amount_eaten}</Text>}
                          </Group>
                          {l.substitution && (
                            <Text size="sm" c="violet.7">
                              Substituted: {l.substitution}
                            </Text>
                          )}
                          {l.notes && <Text size="sm">{l.notes}</Text>}
                          <Text size="xs" c="dimmed">
                            {personName(l.logged_by_email, family)}
                          </Text>
                        </Stack>
                      </Group>
                    ))}
                </Stack>
              </div>
            ))}
          </Stack>
        )}
      </Card>

      {day && (
        <DayLogModal
          date={day}
          existing={byDate.get(day.format('YYYY-MM-DD')) ?? []}
          planByMeal={planByMeal}
          onClose={() => setDay(null)}
          onSaved={reload}
        />
      )}
    </Stack>
  )
}

function DayLogModal({
  date,
  existing,
  planByMeal,
  onClose,
  onSaved,
}: {
  date: Dayjs
  existing: FeedingLog[]
  planByMeal: Partial<Record<Meal, string>>
  onClose: () => void
  onSaved: () => void
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    const d: Record<string, Draft> = {}
    for (const m of DAY_MEALS) {
      const l = existing.find((x) => x.meal === m)
      d[m] = l
        ? { intake: l.intake, amount_eaten: l.amount_eaten ?? '', substitution: l.substitution ?? '', notes: l.notes ?? '' }
        : emptyDraft()
    }
    return d
  })
  const [saving, setSaving] = useState(false)
  const set = (m: Meal, patch: Partial<Draft>) => setDrafts((d) => ({ ...d, [m]: { ...d[m], ...patch } }))

  async function save() {
    setSaving(true)
    const logDate = date.format('YYYY-MM-DD')
    const rows = DAY_MEALS.map((m) => ({ meal: m, ...drafts[m] }))
    const filled = rows.filter((r) => r.intake || r.amount_eaten?.trim() || r.substitution?.trim() || r.notes?.trim())
    const emptied = rows.filter((r) => !filled.includes(r) && existing.some((e) => e.meal === r.meal))
    if (filled.length) {
      const { error } = await supabase.from('feeding_logs').upsert(
        filled.map((r) => ({
          log_date: logDate,
          meal: r.meal,
          intake: r.intake,
          amount_eaten: r.amount_eaten?.trim() || null,
          substitution: r.substitution?.trim() || null,
          notes: r.notes?.trim() || null,
        })),
        { onConflict: 'log_date,meal' },
      )
      if (error) {
        setSaving(false)
        notifications.show({ color: 'red', message: error.message })
        return
      }
    }
    if (emptied.length) {
      await supabase
        .from('feeding_logs')
        .delete()
        .eq('log_date', logDate)
        .in('meal', emptied.map((r) => r.meal))
    }
    setSaving(false)
    onSaved()
    onClose()
  }

  return (
    <Modal opened onClose={onClose} title={`How did Goose eat on ${date.format('dddd, MMM D')}?`} size="lg">
      <Stack>
        {DAY_MEALS.map((m) => (
          <Card key={m} withBorder radius="md" p="sm">
            <Group justify="space-between" mb={6}>
              <Text fw={600}>{MEAL_LABELS[m]}</Text>
              {planByMeal[m] && (
                <Text size="xs" c="dimmed">
                  Plan: {planByMeal[m]}
                </Text>
              )}
            </Group>
            <Chip.Group
              value={drafts[m].intake ?? ''}
              onChange={(v) => set(m, { intake: (v as Intake) || null })}
            >
              <Group gap={6}>
                {(Object.keys(INTAKE_LABELS) as Intake[]).map((k) => (
                  <Chip
                    key={k}
                    value={k}
                    size="xs"
                    color={INTAKE_COLORS[k]}
                    onClick={() => drafts[m].intake === k && set(m, { intake: null })}
                  >
                    {INTAKE_LABELS[k]}
                  </Chip>
                ))}
              </Group>
            </Chip.Group>
            <SimpleGrid cols={{ base: 1, sm: 2 }} mt="xs" spacing="xs">
              <TextInput
                size="xs"
                label="How much"
                placeholder="e.g. both halves, ~6 oz"
                value={drafts[m].amount_eaten ?? ''}
                onChange={(e) => set(m, { amount_eaten: e.currentTarget.value })}
              />
              <TextInput
                size="xs"
                label="Substituted"
                placeholder="e.g. chicken & rice instead of kibble"
                value={drafts[m].substitution ?? ''}
                onChange={(e) => set(m, { substitution: e.currentTarget.value })}
              />
            </SimpleGrid>
            <Textarea
              size="xs"
              mt="xs"
              placeholder="Notes (vomiting, needed coaxing, added pumpkin…)"
              autosize
              minRows={1}
              value={drafts[m].notes ?? ''}
              onChange={(e) => set(m, { notes: e.currentTarget.value })}
            />
          </Card>
        ))}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving}>
            Save day
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
