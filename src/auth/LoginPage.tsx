import { Alert, Button, Center, Paper, Stack, Text, TextInput, Title } from '@mantine/core'
import { IconMail, IconPaw } from '@tabler/icons-react'
import { useState } from 'react'
import { supabase } from '../lib/supabase'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function send(e: React.FormEvent) {
    e.preventDefault()
    setSending(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL },
    })
    setSending(false)
    if (error) {
      setError(
        /limited|not allowed|signups/i.test(error.message)
          ? 'This email is not on the family list.'
          : error.message,
      )
    } else {
      setSent(true)
    }
  }

  return (
    <Center mih="100vh" p="md" bg="var(--mantine-color-gray-0)">
      <Paper withBorder shadow="sm" radius="lg" p="xl" w="100%" maw={420}>
        <Stack>
          <Stack gap={4} align="center">
            <IconPaw size={40} color="var(--mantine-color-teal-7)" />
            <Title order={2}>Goose Health</Title>
            <Text c="dimmed" size="sm" ta="center">
              Our private place for Goose's records, labs and research.
            </Text>
          </Stack>
          {sent ? (
            <Alert color="teal" icon={<IconMail />} title="Check your email">
              We sent a sign-in link to {email}. Open it in this same browser.
            </Alert>
          ) : (
            <form onSubmit={send}>
              <Stack>
                <TextInput
                  label="Email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.currentTarget.value)}
                />
                {error && <Alert color="red">{error}</Alert>}
                <Button type="submit" loading={sending} fullWidth>
                  Email me a sign-in link
                </Button>
              </Stack>
            </form>
          )}
        </Stack>
      </Paper>
    </Center>
  )
}
