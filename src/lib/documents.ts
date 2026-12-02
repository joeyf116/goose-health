import { notifications } from '@mantine/notifications'
import { BUCKET, supabase } from './supabase'
import type { DocumentRow } from './types'

export async function openDocument(doc: Pick<DocumentRow, 'storage_path'>) {
  // Open the tab synchronously so pop-up blockers allow it, then point it at the signed URL.
  const win = window.open('', '_blank')
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(doc.storage_path, 60 * 10)
  if (error || !data) {
    win?.close()
    notifications.show({ color: 'red', message: error?.message ?? 'Could not open file' })
    return
  }
  if (win) win.location.href = data.signedUrl
  else window.location.href = data.signedUrl
}

export async function deleteDocument(doc: Pick<DocumentRow, 'id' | 'storage_path'>) {
  const { error } = await supabase.storage.from(BUCKET).remove([doc.storage_path])
  if (error) throw new Error(error.message)
  const res = await supabase.from('documents').delete().eq('id', doc.id)
  if (res.error) throw new Error(res.error.message)
}
