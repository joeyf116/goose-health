import { Alert, Anchor, Button, Center, Paper, PasswordInput, SegmentedControl, Stack, Text, TextInput, Title } from '@mantine/core'
import { IconMail, IconPaw } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { functionError } from '../lib/functionError'
import { supabase } from '../lib/supabase'

interface LoginName {
  key: string
  name: string
}

export function LoginPage() {
  const [names, setNames] = useState<LoginName[]>([])
  const [who, setWho] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emailMode, setEmailMode] = useState(false)

  useEffect(() => {
    supabase.rpc('login_names').then(({ data }) => {
      const list = (data ?? []) as LoginName[]
      setNames(list)
      let last: string | null = null
      try {
        last = localStorage.getItem('goose.lastWho')
      } catch {
        /* storage unavailable */
      }
      setWho(list.find((n) => n.key === last)?.key ?? list[0]?.key ?? '')
    })
  }, [])

  async function signIn(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.functions.invoke('family-auth', {
      body: { action: 'sign_in', who, password },
    })
    if (error) {
      setError(await functionError(error))
      setBusy(false)
      return
    }
    try {
      localStorage.setItem('goose.lastWho', who)
    } catch {
      /* storage unavailable */
    }
    const { error: sessionError } = await supabase.auth.setSession(data)
    if (sessionError) setError(sessionError.message)
    setBusy(false)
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
          {emailMode ? (
            <EmailLink onBack={() => setEmailMode(false)} />
          ) : (
            <form onSubmit={signIn}>
              <Stack>
                {names.length > 1 && (
                  <div>
                    <Text size="sm" fw={500} mb={4}>
                      Who's signing in?
                    </Text>
                    <SegmentedControl
                      fullWidth
                      value={who}
                      onChange={setWho}
                      data={names.map((n) => ({ value: n.key, label: n.name }))}
                    />
                  </div>
                )}
                <PasswordInput
                  label="Family password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.currentTarget.value)}
                />
                {error && <Alert color="red">{error}</Alert>}
                <Button type="submit" loading={busy} disabled={!who || !password} fullWidth size="md">
                  Sign in
                </Button>
                <Anchor component="button" type="button" size="sm" ta="center" onClick={() => setEmailMode(true)}>
                  Forgot the password? Email me a sign-in link
                </Anchor>
              </Stack>
            </form>
          )}
        </Stack>
      </Paper>
    </Center>
  )
}

function EmailLink({ onBack }: { onBack: () => void }) {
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
      setError(/limited|not allowed|signups/i.test(error.message) ? 'This email is not on the family list.' : error.message)
    } else {
      setSent(true)
    }
  }

  if (sent)
    return (
      <Alert color="teal" icon={<IconMail />} title="Check your email">
        We sent a sign-in link to {email}. Open it in this same browser.
      </Alert>
    )
  return (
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
        <Anchor component="button" type="button" size="sm" ta="center" onClick={onBack}>
          Back to password
        </Anchor>
      </Stack>
    </form>
  )
}
