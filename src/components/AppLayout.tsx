import { Alert, Loader, AppShell, Burger, Group, NavLink, ScrollArea, Text, Button, ActionIcon, Menu } from '@mantine/core'
import { useDisclosure, useNetwork } from '@mantine/hooks'
import { Suspense } from 'react'
import {
  IconFlask,
  IconFileText,
  IconHome,
  IconLogout,
  IconKey,
  IconUserCircle,
  IconNotebook,
  IconPaw,
  IconSparkles,
  IconId,
  IconBowl,
  IconStethoscope,
  IconWifiOff,
} from '@tabler/icons-react'
import { NavLink as RouterLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { ChangePasswordModal } from './ChangePasswordModal'
import { ErrorBoundary } from './ErrorBoundary'

const links = [
  { to: '/', label: 'Overview', icon: IconHome },
  { to: '/summary', label: 'Vet visit summary', icon: IconStethoscope },
  { to: '/documents', label: 'Documents', icon: IconFileText },
  { to: '/care', label: 'Diet & meds', icon: IconBowl },
  { to: '/labs', label: 'Lab results', icon: IconFlask },
  { to: '/notes', label: 'Notes & journal', icon: IconNotebook },
  { to: '/research', label: 'AI research', icon: IconSparkles },
  { to: '/profile', label: "Goose's profile", icon: IconId },
]

export function AppLayout() {
  const [opened, { toggle, close }] = useDisclosure()
  const [pwOpened, { open: openPw, close: closePw }] = useDisclosure()
  const { session } = useAuth()
  const { pathname } = useLocation()
  const offline = !useNetwork().online

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding="md"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Group gap="xs">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="Menu" />
            <IconPaw color="var(--mantine-color-teal-7)" />
            <Text fw={700}>Goose Health</Text>
          </Group>
          <Group gap="xs">
            <Text size="sm" c="dimmed" visibleFrom="sm">
              {session?.user.email}
            </Text>
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon variant="subtle" color="gray" size="lg" aria-label="Account">
                  <IconUserCircle size={22} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>{session?.user.email}</Menu.Label>
                <Menu.Item leftSection={<IconKey size={14} />} onClick={openPw}>
                  Set family password
                </Menu.Item>
                <Menu.Item leftSection={<IconLogout size={14} />} onClick={() => supabase.auth.signOut()}>
                  Sign out
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="xs">
        <AppShell.Section grow component={ScrollArea}>
          {links.map((l) => (
            <NavLink
              key={l.to}
              component={RouterLink}
              to={l.to}
              label={l.label}
              leftSection={<l.icon size={18} />}
              active={l.to === '/' ? pathname === '/' : pathname.startsWith(l.to)}
              onClick={close}
              style={{ borderRadius: 8 }}
            />
          ))}
        </AppShell.Section>
        <AppShell.Section>
          <Button
            hiddenFrom="sm"
            variant="subtle"
            color="gray"
            fullWidth
            leftSection={<IconLogout size={16} />}
            onClick={() => supabase.auth.signOut()}
          >
            Sign out
          </Button>
        </AppShell.Section>
      </AppShell.Navbar>
      <ChangePasswordModal opened={pwOpened} onClose={closePw} />
      <AppShell.Main bg="var(--mantine-color-gray-0)">
        {offline && (
          <Alert color="yellow" variant="light" icon={<IconWifiOff size={18} />} mb="md" p="xs">
            You're offline. You can read what's already open, but changes won't save until you reconnect.
          </Alert>
        )}
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<Loader />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </AppShell.Main>
    </AppShell>
  )
}
