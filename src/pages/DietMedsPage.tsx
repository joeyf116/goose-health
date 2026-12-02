import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Collapse,
  Grid,
  Group,
  Loader,
  Menu,
  Stack,
  Tabs,
  Text,
  Textarea,
  Timeline,
  Title,
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import {
  IconCalendar,
  IconCheck,
  IconDots,
  IconHistory,
  IconPencil,
  IconPill,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlus,
  IconToolsKitchen2,
  IconX,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CareItemModal } from '../components/CareItemModal'
import { FeedingCalendar } from '../components/FeedingCalendar'
import { PageHeader } from '../components/PageHeader'
import { FIELD_LABELS, nextDue, slotsFor, type Slot } from '../lib/care'
import { fmtDate } from '../lib/format'
import { loadFamily, personName } from '../lib/people'
import { supabase } from '../lib/supabase'
import {
  CARE_CATEGORY_LABELS,
  CARE_TIMING_LABELS,
  type CareCategory,
  type CareHistoryRow,
  type CareItem,
  type CarePlan,
  type FamilyMember,
  type Meal,
} from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'

const SLOT_LABELS: Record<Slot, string> = { am: 'Morning', afternoon: 'Afternoon', pm: 'Evening', as_needed: 'As needed' }

export function DietMedsPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? 'plan'
  const [family, setFamily] = useState<FamilyMember[]>([])
  useEffect(() => {
    loadFamily().then(setFamily)
  }, [])

  const { data, loading, error, reload } = useAsync(async () => {
    const [items, plan] = await Promise.all([
      supabase.from('care_items').select('*').order('sort_order').order('name'),
      supabase.from('care_plan').select('*').maybeSingle(),
    ])
    return { items: unwrap(items) as CareItem[], plan: unwrap(plan) as CarePlan | null }
  })

  const planByMeal = useMemo(() => {
    const out: Partial<Record<Meal, string>> = {}
    for (const i of data?.items ?? []) {
      if (i.category === 'feeding' && i.status === 'active' && ['am', 'afternoon', 'pm'].includes(i.timing)) {
        out[i.timing as Meal] = [i.amount, i.instructions].filter(Boolean).join(' · ')
      }
    }
    return out
  }, [data])

  return (
    <>
      <PageHeader
        title="Diet & meds"
        description="The current plan you both follow. Every change is recorded with who made it and when."
      />
      <Tabs value={tab} onChange={(v) => setParams(v === 'plan' ? {} : { tab: v ?? 'plan' }, { replace: true })}>
        <Tabs.List mb="md">
          <Tabs.Tab value="plan" leftSection={<IconPill size={16} />}>
            Current plan
          </Tabs.Tab>
          <Tabs.Tab value="log" leftSection={<IconCalendar size={16} />}>
            Feeding log
          </Tabs.Tab>
          <Tabs.Tab value="history" leftSection={<IconHistory size={16} />}>
            Changes
          </Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="plan">
          {loading && !data ? (
            <Loader />
          ) : error ? (
            <Alert color="red">{error}</Alert>
          ) : (
            <PlanView items={data!.items} plan={data!.plan} reload={reload} />
          )}
        </Tabs.Panel>
        <Tabs.Panel value="log">{tab === 'log' && <FeedingCalendar planByMeal={planByMeal} />}</Tabs.Panel>
        <Tabs.Panel value="history">{tab === 'history' && <HistoryView family={family} />}</Tabs.Panel>
      </Tabs>
    </>
  )
}

function PlanView({ items, plan, reload }: { items: CareItem[]; plan: CarePlan | null; reload: () => void }) {
  const [editing, setEditing] = useState<CareItem | null>(null)
  const [newCategory, setNewCategory] = useState<CareCategory>('medication')
  const [opened, { open, close }] = useDisclosure()
  const [showStopped, { toggle: toggleStopped }] = useDisclosure()

  const active = items.filter((i) => i.status !== 'stopped')
  const stopped = items.filter((i) => i.status === 'stopped')
  const diet = active.filter((i) => ['feeding', 'food_addition'].includes(i.category) || (i.category === 'supplement' && i.name.toLowerCase().includes('fortiflora')))
  const dietIds = new Set(diet.map((i) => i.id))
  const meds = active.filter((i) => !dietIds.has(i.id) && i.category !== 'preventive')
  const preventives = active.filter((i) => i.category === 'preventive')

  const schedule = useMemo(() => {
    const s: Record<Slot, CareItem[]> = { am: [], afternoon: [], pm: [], as_needed: [] }
    for (const i of active.filter((x) => x.status === 'active')) for (const slot of slotsFor(i.timing)) s[slot].push(i)
    return s
  }, [active])

  function add(category: CareCategory) {
    setEditing(null)
    setNewCategory(category)
    open()
  }
  function edit(item: CareItem) {
    setEditing(item)
    open()
  }
  async function setStatus(item: CareItem, status: CareItem['status']) {
    const { error } = await supabase
      .from('care_items')
      .update({ status, stopped_on: status === 'stopped' ? dayjs().format('YYYY-MM-DD') : null })
      .eq('id', item.id)
    if (error) notifications.show({ color: 'red', message: error.message })
    reload()
  }
  async function markGiven(item: CareItem) {
    const { error } = await supabase.from('care_items').update({ last_given: dayjs().format('YYYY-MM-DD') }).eq('id', item.id)
    if (error) notifications.show({ color: 'red', message: error.message })
    else notifications.show({ color: 'teal', message: `${item.name} marked as given today` })
    reload()
  }

  const itemActions = (i: CareItem) => (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" aria-label="Actions">
          <IconDots size={16} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<IconPencil size={14} />} onClick={() => edit(i)}>
          Edit
        </Menu.Item>
        {i.category === 'preventive' && (
          <Menu.Item leftSection={<IconCheck size={14} />} onClick={() => markGiven(i)}>
            Given today
          </Menu.Item>
        )}
        {i.status === 'active' ? (
          <Menu.Item leftSection={<IconPlayerPause size={14} />} onClick={() => setStatus(i, 'paused')}>
            Pause
          </Menu.Item>
        ) : (
          <Menu.Item leftSection={<IconPlayerPlay size={14} />} onClick={() => setStatus(i, 'active')}>
            Resume
          </Menu.Item>
        )}
        {i.status !== 'stopped' && (
          <Menu.Item color="red" leftSection={<IconX size={14} />} onClick={() => setStatus(i, 'stopped')}>
            Stop
          </Menu.Item>
        )}
      </Menu.Dropdown>
    </Menu>
  )

  const row = (i: CareItem) => (
    <Group key={i.id} justify="space-between" align="flex-start" wrap="nowrap" py={6} style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <div style={{ minWidth: 0 }}>
        <Group gap={6}>
          <Text fw={600} size="sm">
            {i.name}
          </Text>
          {i.amount && <Text size="sm">{i.amount}</Text>}
          {i.status === 'paused' && (
            <Badge size="xs" color="yellow" variant="light">
              paused
            </Badge>
          )}
        </Group>
        <Text size="xs" c="dimmed">
          {[CARE_TIMING_LABELS[i.timing], i.purpose].filter(Boolean).join(' · ')}
        </Text>
        {i.instructions && <Text size="xs">{i.instructions}</Text>}
      </div>
      {itemActions(i)}
    </Group>
  )

  return (
    <Grid>
      <Grid.Col span={{ base: 12, lg: 5 }}>
        <Card withBorder radius="md">
          <Title order={4} mb="xs">
            Today's schedule
          </Title>
          <Stack gap="sm">
            {(Object.keys(SLOT_LABELS) as Slot[]).map((slot) =>
              schedule[slot].length ? (
                <div key={slot}>
                  <Text size="xs" fw={700} c="teal.8" tt="uppercase">
                    {SLOT_LABELS[slot]}
                  </Text>
                  {schedule[slot].map((i) => (
                    <Group key={i.id} gap={6} wrap="nowrap">
                      {i.category === 'feeding' || i.category === 'food_addition' ? (
                        <IconToolsKitchen2 size={14} color="var(--mantine-color-orange-6)" />
                      ) : (
                        <IconPill size={14} color="var(--mantine-color-blue-6)" />
                      )}
                      <Text size="sm">
                        <b>{i.name}</b>
                        {i.amount ? ` · ${i.amount}` : ''}
                      </Text>
                    </Group>
                  ))}
                </div>
              ) : null,
            )}
            {preventives.length > 0 && (
              <div>
                <Text size="xs" fw={700} c="teal.8" tt="uppercase">
                  Preventives
                </Text>
                {preventives.map((p) => {
                  const due = nextDue(p)
                  const overdue = due && due.isBefore(dayjs(), 'day')
                  const soon = due && !overdue && due.diff(dayjs(), 'day') <= 7
                  return (
                    <Group key={p.id} gap={6}>
                      <Text size="sm">
                        <b>{p.name}</b>: next due {due ? fmtDate(due.format('YYYY-MM-DD')) : 'unknown'}
                      </Text>
                      {overdue && (
                        <Badge size="xs" color="red">
                          overdue
                        </Badge>
                      )}
                      {soon && (
                        <Badge size="xs" color="yellow">
                          this week
                        </Badge>
                      )}
                    </Group>
                  )
                })}
              </div>
            )}
          </Stack>
        </Card>
        <DietNotes plan={plan} onSaved={reload} />
      </Grid.Col>
      <Grid.Col span={{ base: 12, lg: 7 }}>
        <Stack>
          <Card withBorder radius="md">
            <Group justify="space-between" mb="xs">
              <Title order={4}>Diet</Title>
              <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => add('feeding')}>
                Add
              </Button>
            </Group>
            {diet.map(row)}
          </Card>
          <Card withBorder radius="md">
            <Group justify="space-between" mb="xs">
              <Title order={4}>Medications & supplements</Title>
              <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => add('medication')}>
                Add
              </Button>
            </Group>
            {meds.map(row)}
          </Card>
          <Card withBorder radius="md">
            <Group justify="space-between" mb="xs">
              <Title order={4}>Preventives</Title>
              <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => add('preventive')}>
                Add
              </Button>
            </Group>
            {preventives.map((p) => (
              <Group key={p.id} justify="space-between" wrap="nowrap" py={6} style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
                <div>
                  <Text fw={600} size="sm">
                    {p.name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {[p.purpose, p.interval_days ? `every ${p.interval_days} days` : null, `last given ${fmtDate(p.last_given)}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {p.instructions && <Text size="xs">{p.instructions}</Text>}
                </div>
                <Group gap={4} wrap="nowrap">
                  <Button size="compact-xs" variant="light" onClick={() => markGiven(p)}>
                    Given today
                  </Button>
                  {itemActions(p)}
                </Group>
              </Group>
            ))}
          </Card>
          {stopped.length > 0 && (
            <Card withBorder radius="md">
              <Button variant="subtle" color="gray" size="xs" onClick={toggleStopped}>
                {showStopped ? 'Hide' : 'Show'} stopped ({stopped.length})
              </Button>
              <Collapse expanded={showStopped}>
                {stopped.map((i) => (
                  <Group key={i.id} justify="space-between" py={6}>
                    <Text size="sm" c="dimmed">
                      {i.name} {i.amount} · {CARE_CATEGORY_LABELS[i.category]} · stopped {fmtDate(i.stopped_on)}
                    </Text>
                    <Button size="compact-xs" variant="subtle" onClick={() => setStatus(i, 'active')}>
                      Restart
                    </Button>
                  </Group>
                ))}
              </Collapse>
            </Card>
          )}
        </Stack>
      </Grid.Col>
      <CareItemModal item={editing} defaultCategory={newCategory} opened={opened} onClose={close} onSaved={reload} />
    </Grid>
  )
}

function DietNotes({ plan, onSaved }: { plan: CarePlan | null; onSaved: () => void }) {
  const [value, setValue] = useState(plan?.diet_notes ?? '')
  const [saving, setSaving] = useState(false)
  const dirty = value !== (plan?.diet_notes ?? '')
  async function save() {
    setSaving(true)
    const { error } = await supabase.from('care_plan').upsert({ id: 1, diet_notes: value })
    setSaving(false)
    if (error) notifications.show({ color: 'red', message: error.message })
    else onSaved()
  }
  return (
    <Card withBorder radius="md" mt="md">
      <Title order={5} mb="xs">
        Feeding notes
      </Title>
      <Textarea
        autosize
        minRows={3}
        value={value}
        onChange={(e) => setValue(e.currentTarget.value)}
        placeholder="Daily totals, brands, tricks that help him eat…"
      />
      <Group justify="space-between" mt="xs">
        <Text size="xs" c="dimmed">
          {plan?.updated_at ? `Updated ${fmtDate(plan.updated_at)}` : ''}
        </Text>
        <Button size="xs" onClick={save} loading={saving} disabled={!dirty}>
          Save notes
        </Button>
      </Group>
    </Card>
  )
}

function describe(h: CareHistoryRow): string {
  const name = h.item_name ?? 'item'
  if (h.action === 'insert') return h.table_name === 'care_plan' ? 'Set the feeding notes' : `Added ${name}`
  if (h.action === 'delete') return `Removed ${name}`
  const o = h.old_data ?? {}
  const n = h.new_data ?? {}
  if (o.status !== n.status) {
    if (n.status === 'stopped') return `Stopped ${name}`
    if (n.status === 'paused') return `Paused ${name}`
    if (n.status === 'active') return `Restarted ${name}`
  }
  if (h.table_name === 'care_plan') return 'Updated the feeding notes'
  return `Updated ${name}`
}

function changes(h: CareHistoryRow) {
  if (h.action !== 'update') return []
  const o = h.old_data ?? {}
  const n = h.new_data ?? {}
  return Object.keys(FIELD_LABELS)
    .filter((k) => k !== 'sort_order' && k !== 'status' && JSON.stringify(o[k] ?? null) !== JSON.stringify(n[k] ?? null))
    .map((k) => ({ field: FIELD_LABELS[k], from: o[k] as string | null, to: n[k] as string | null }))
}

function HistoryView({ family }: { family: FamilyMember[] }) {
  const { data, loading, error } = useAsync(
    async () =>
      unwrap(await supabase.from('care_history').select('*').order('changed_at', { ascending: false }).limit(200)) as CareHistoryRow[],
  )
  if (loading && !data) return <Loader />
  if (error) return <Alert color="red">{error}</Alert>
  if (!data?.length)
    return (
      <Card withBorder radius="md" p="xl">
        <Text c="dimmed" ta="center">
          No changes yet. When either of you edits the diet or meds, it shows up here.
        </Text>
      </Card>
    )
  return (
    <Card withBorder radius="md">
      <Timeline bulletSize={14} lineWidth={2}>
        {data.map((h) => (
          <Timeline.Item key={h.id} title={<Text size="sm" fw={600}>{describe(h)}</Text>}>
            {changes(h).map((c) => (
              <Text size="xs" key={c.field}>
                {c.field}: <s style={{ color: 'var(--mantine-color-dimmed)' }}>{String(c.from ?? '—')}</s> → {String(c.to ?? '—')}
              </Text>
            ))}
            <Text size="xs" c="dimmed">
              {personName(h.changed_by_email, family)} · {dayjs(h.changed_at).format('MMM D, YYYY h:mm A')}
            </Text>
          </Timeline.Item>
        ))}
      </Timeline>
    </Card>
  )
}
