import { LoadError } from '../components/LoadError'
import {
  ActionIcon,
  Badge,
  Button,
  Card,
  Group,
  Menu,
  SegmentedControl,
  Stack,
  Table,
  Text,
  TextInput,
  Loader,
  ScrollArea,
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { IconDots, IconExternalLink, IconSearch, IconSparkles, IconTrash, IconUpload } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { UploadModal } from '../components/UploadModal'
import { deleteDocument, openDocument } from '../lib/documents'
import { fmtBytes, fmtDate } from '../lib/format'
import { supabase } from '../lib/supabase'
import { CATEGORY_COLORS, CATEGORY_LABELS, type DocumentCategory, type DocumentRow } from '../lib/types'
import { unwrap, useAsync } from '../lib/useAsync'

export function DocumentsPage() {
  const [opened, { open, close }] = useDisclosure()
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<string>('all')
  const navigate = useNavigate()
  const { data, loading, error, reload } = useAsync(async () =>
    unwrap(
      await supabase
        .from('documents')
        .select('*')
        .order('document_date', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false }),
    ) as DocumentRow[],
  )

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (data ?? []).filter(
      (d) =>
        (cat === 'all' || d.category === cat) &&
        (!q || [d.title, d.notes, d.file_name].some((s) => s?.toLowerCase().includes(q))),
    )
  }, [data, query, cat])

  function confirmDelete(doc: DocumentRow) {
    modals.openConfirmModal({
      title: 'Delete document?',
      children: <Text size="sm">“{doc.title}” will be removed for both of you. This can't be undone.</Text>,
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: async () => {
        try {
          await deleteDocument(doc)
          reload()
        } catch (e) {
          notifications.show({ color: 'red', message: (e as Error).message })
        }
      },
    })
  }

  const menu = (d: DocumentRow) => (
                      <Menu position="bottom-end" withinPortal>
                        <Menu.Target>
                          <ActionIcon variant="subtle" color="gray" aria-label="Actions">
                            <IconDots size={16} />
                          </ActionIcon>
                        </Menu.Target>
                        <Menu.Dropdown>
                          <Menu.Item leftSection={<IconExternalLink size={14} />} onClick={() => openDocument(d)}>
                            Open
                          </Menu.Item>
                          <Menu.Item
                            leftSection={<IconSparkles size={14} />}
                            onClick={() => navigate(`/research?doc=${d.id}`)}
                          >
                            Ask AI about this
                          </Menu.Item>
                          <Menu.Divider />
                          <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => confirmDelete(d)}>
                            Delete
                          </Menu.Item>
                        </Menu.Dropdown>
                      </Menu>
  )

  return (
    <>
      <PageHeader
        title="Documents"
        description="Vet records, lab reports, imaging and research papers, shared between you."
        actions={
          <Button leftSection={<IconUpload size={16} />} onClick={open}>
            Upload
          </Button>
        }
      />
      <Card withBorder radius="md" p={0}>
        <Stack p="sm" gap="sm">
          <Group wrap="wrap">
            <TextInput
              placeholder="Search titles and notes"
              leftSection={<IconSearch size={16} />}
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
              style={{ flex: 1, minWidth: 200 }}
            />
          </Group>
          <ScrollArea type="auto">
            <SegmentedControl
              size="xs"
              value={cat}
              onChange={setCat}
              data={[{ value: 'all', label: 'All' }, ...Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }))]}
            />
          </ScrollArea>
        </Stack>
        {loading && !data ? (
          <Group justify="center" p="xl">
            <Loader />
          </Group>
        ) : error && !data ? (
          <LoadError error={error} onRetry={reload} />
        ) : rows.length === 0 ? (
          <Text c="dimmed" ta="center" p="xl">
            {data?.length ? 'No documents match.' : 'No documents yet. Upload Goose’s first records to get started.'}
          </Text>
        ) : (
          <>
          <Stack gap={0} hiddenFrom="sm">
            {rows.map((d) => (
              <Group
                key={d.id}
                wrap="nowrap"
                align="flex-start"
                px="sm"
                py="sm"
                style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}
              >
                <div style={{ flex: 1, minWidth: 0 }} onClick={() => openDocument(d)}>
                  <Text fw={600} c="teal.8">
                    {d.title}
                  </Text>
                  <Group gap={6} mt={2}>
                    <Badge size="sm" variant="light" color={CATEGORY_COLORS[d.category as DocumentCategory]}>
                      {CATEGORY_LABELS[d.category as DocumentCategory]}
                    </Badge>
                    <Text size="sm" c="dimmed">
                      {fmtDate(d.document_date)}
                    </Text>
                  </Group>
                  {d.notes && (
                    <Text size="sm" c="dimmed" lineClamp={3} mt={4}>
                      {d.notes}
                    </Text>
                  )}
                </div>
                {menu(d)}
              </Group>
            ))}
          </Stack>
          <Table.ScrollContainer minWidth={640} visibleFrom="sm">
            <Table highlightOnHover verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Title</Table.Th>
                  <Table.Th>Category</Table.Th>
                  <Table.Th>Date</Table.Th>
                  <Table.Th>Size</Table.Th>
                  <Table.Th w={40} />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((d) => (
                  <Table.Tr key={d.id}>
                    <Table.Td>
                      <Text
                        fw={500}
                        size="sm"
                        style={{ cursor: 'pointer' }}
                        onClick={() => openDocument(d)}
                        c="teal.8"
                      >
                        {d.title}
                      </Text>
                      {d.notes && (
                        <Text size="xs" c="dimmed" lineClamp={2}>
                          {d.notes}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Badge variant="light" color={CATEGORY_COLORS[d.category as DocumentCategory]}>
                        {CATEGORY_LABELS[d.category as DocumentCategory]}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{fmtDate(d.document_date)}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c="dimmed">
                        {fmtBytes(d.size_bytes)}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      {menu(d)}
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          </>
        )}
      </Card>
      <UploadModal opened={opened} onClose={close} onUploaded={reload} />
    </>
  )
}
