import { Alert, Button, Group, Modal, PasswordInput, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { functionError } from '../lib/functionError'
import { supabase } from '../lib/supabase'

export function ChangePasswordModal({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mismatch = confirm.length > 0 && pw !== confirm

  async function save() {
    setBusy(true)
    setError(null)
    const { error } = await supabase.functions.invoke('family-auth', { body: { action: 'set_password', password: pw } })
    setBusy(false)
    if (error) {
      setError(await functionError(error))
      return
    }
    notifications.show({ color: 'teal', message: 'Family password updated for both of you' })
    setPw('')
    setConfirm('')
    onClose()
  }

  return (
    <Modal opened={opened} onClose={onClose} title="Set family password">
      <Stack>
        <Text size="sm" c="dimmed">
          This one password works for everyone on the family list. Each of you still signs in under your own name, so
          changes show who made them. A short phrase like “goose loves pumpkin 2026” is easy to share and hard to guess.
        </Text>
        <PasswordInput
          label="New password"
          description="At least 10 characters"
          autoComplete="new-password"
          value={pw}
          onChange={(e) => setPw(e.currentTarget.value)}
        />
        <PasswordInput
          label="Type it again"
          autoComplete="new-password"
          value={confirm}
          error={mismatch ? "Doesn't match" : undefined}
          onChange={(e) => setConfirm(e.currentTarget.value)}
        />
        {error && <Alert color="red">{error}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy} disabled={pw.length < 10 || pw !== confirm}>
            Save password
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
