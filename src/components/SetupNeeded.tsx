import { Alert, Center, Code, Stack, Text } from '@mantine/core'

export function SetupNeeded() {
  return (
    <Center mih="100vh" p="md">
      <Alert title="Supabase is not configured" color="yellow" maw={560}>
        <Stack gap="xs">
          <Text size="sm">
            Set <Code>VITE_SUPABASE_URL</Code> and <Code>VITE_SUPABASE_PUBLISHABLE_KEY</Code> in{' '}
            <Code>.env.production</Code> (for the deployed site) or <Code>.env.local</Code> (for local dev).
          </Text>
        </Stack>
      </Alert>
    </Center>
  )
}
