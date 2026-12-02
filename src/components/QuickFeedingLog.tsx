import { Anchor, Badge, Button, Card, Chip, Group, Loader, SegmentedControl, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconBowl, IconPencil } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { friendlyError } from '../lib/errors'
import { fetchFeedingLogs, MAIN_MEALS, mealForHour, planByMeal, setMealIntake } from '../lib/feeding'
import { loadFamily, personName } from '../lib/people'
import { supabase } from '../lib/supabase'
import { INTAKE_COLORS, INTAKE_LABELS, type CareItem, type FamilyMember, type FeedingLog, type Intake, type Meal } from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'
import { DayLogModal } from './FeedingCalendar'
import { LoadError } from './LoadError'

const QUICK_LABELS: Record<Meal, string> = {
  am: 'Morning',
  afternoon: 'Afternoon',
  pm: 'Dinner',
  snack: 'Snacks',
  day: 'Whole day',
}

/** One-tap feeding log for today (or yesterday), for the Overview page. */
export function QuickFeedingLog() {
  const [which, setWhich] = useState<'today' | 'yesterday'>('today')
  const date = which === 'today' ? dayjs().startOf('day') : dayjs().subtract(1, 'day').startOf('day')
  const dateKey = date.format('YYYY-MM-DD')
  const [details, setDetails] = useState(false)
  const [saving, setSaving] = useState<Meal | null>(null)
  const [family, setFamily] = useState<FamilyMember[]>([])
  useEffect(() => {
    loadFamily().then(setFamily)
  }, [])

  const { data, loading, error, reload, setData } = useAsync(async () => {
    const [logs, items] = await Promise.all([
      fetchFeedingLogs(dateKey, dateKey),
      supabase.from('care_items').select('category, status, timing, amount, instructions').eq('category', 'feeding'),
    ])
    return { logs, plan: planByMeal(unwrap(items) as CareItem[]) }
  }, [dateKey])

  const suggested = which === 'today' ? mealForHour(dayjs().hour()) : null
  const logFor = (m: Meal) => data?.logs.find((l) => l.meal === m)

  async function tap(meal: Meal, value: Intake) {
    const existing = logFor(meal)
    const intake = existing?.intake === value ? null : value // tapping the chosen one clears it
    // Show the choice right away; roll back if the save fails.
    const before = data
    setData((d) =>
      d
        ? {
            ...d,
            logs: existing
              ? d.logs.map((l) => (l.meal === meal ? { ...l, intake } : l))
              : [...d.logs, { id: `tmp-${meal}`, log_date: dateKey, meal, intake } as FeedingLog],
          }
        : d,
    )
    setSaving(meal)
    try {
      await setMealIntake(dateKey, meal, intake, existing)
      reload()
    } catch (e) {
      setData(before)
      notifications.show({ color: 'red', title: 'Not saved', message: friendlyError(e) })
    } finally {
      setSaving(null)
    }
  }

  return (
    <Card withBorder radius="md">
      <Group justify="space-between" mb="sm" wrap="nowrap">
        <Group gap="xs" wrap="nowrap">
          <IconBowl size={18} />
          <Text fw={600}>How did he eat?</Text>
          {loading && data && <Loader size="xs" />}
        </Group>
        <SegmentedControl
          size="xs"
          value={which}
          onChange={(v) => setWhich(v as 'today' | 'yesterday')}
          data={[
            { value: 'today', label: 'Today' },
            { value: 'yesterday', label: 'Yesterday' },
          ]}
        />
      </Group>

      {error && <LoadError error={error} onRetry={reload} />}
      {loading && !data ? (
        <Loader size="sm" />
      ) : (
        <Stack gap="md">
          {MAIN_MEALS.map((m) => {
            const l = logFor(m)
            return (
              <div key={m}>
                <Group gap={6} mb={4} wrap="nowrap">
                  <Text fw={600} size="sm">
                    {QUICK_LABELS[m]}
                  </Text>
                  {suggested === m && !l?.intake && (
                    <Badge size="xs" variant="light">
                      Now
                    </Badge>
                  )}
                  {saving === m && <Loader size={12} />}
                  {l?.logged_by_email && saving !== m && (
                    <Text size="xs" c="dimmed">
                      · {personName(l.logged_by_email, family)}
                    </Text>
                  )}
                </Group>
                {data?.plan[m] && (
                  <Text size="xs" c="dimmed" mb={6} lineClamp={2}>
                    {data.plan[m]}
                  </Text>
                )}
                <Group gap={6}>
                  {(Object.keys(INTAKE_LABELS) as Intake[]).map((k) => (
                    <Chip
                      key={k}
                      size="sm"
                      color={INTAKE_COLORS[k]}
                      checked={l?.intake === k}
                      onChange={() => tap(m, k)}
                      disabled={saving === m}
                    >
                      {INTAKE_LABELS[k]}
                    </Chip>
                  ))}
                </Group>
                {(l?.amount_eaten || l?.substitution || l?.notes) && (
                  <Text size="xs" mt={4}>
                    {[l.amount_eaten, l.substitution && `Substituted: ${l.substitution}`, l.notes].filter(Boolean).join(' · ')}
                  </Text>
                )}
              </div>
            )
          })}
          <Group justify="space-between">
            <Anchor component={Link} to="/care?tab=log" size="sm">
              Feeding calendar
            </Anchor>
            <Button size="xs" variant="default" leftSection={<IconPencil size={14} />} onClick={() => setDetails(true)}>
              Add amounts, swaps or notes
            </Button>
          </Group>
        </Stack>
      )}

      {details && data && (
        <DayLogModal
          date={date}
          existing={data.logs}
          planByMeal={data.plan}
          onClose={() => setDetails(false)}
          onSaved={reload}
        />
      )}
    </Card>
  )
}
