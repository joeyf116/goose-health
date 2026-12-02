import { Button, Center, Stack, Text, Title } from '@mantine/core'
import { Component, type ReactNode } from 'react'

/**
 * Catches a crash in one page so the rest of the app (and the menu) keeps working.
 * Give it key={pathname} so moving to another page clears the error.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <Center py="xl">
        <Stack align="center" gap="xs" maw={420}>
          <Title order={4}>This page hit a problem</Title>
          <Text size="sm" c="dimmed" ta="center">
            Nothing you saved is lost. Reloading usually fixes it.
          </Text>
          <Text size="xs" c="dimmed" ta="center">
            {this.state.error.message}
          </Text>
          <Button onClick={() => window.location.reload()}>Reload</Button>
        </Stack>
      </Center>
    )
  }
}
