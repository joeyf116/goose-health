export type DocumentCategory =
  | 'lab'
  | 'vet_record'
  | 'imaging'
  | 'prescription'
  | 'research'
  | 'invoice'
  | 'photo'
  | 'other'

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  lab: 'Lab results',
  vet_record: 'Vet record',
  imaging: 'Imaging',
  prescription: 'Prescription',
  research: 'Research',
  invoice: 'Invoice',
  photo: 'Photo',
  other: 'Other',
}

export const CATEGORY_COLORS: Record<DocumentCategory, string> = {
  lab: 'teal',
  vet_record: 'blue',
  imaging: 'violet',
  prescription: 'orange',
  research: 'grape',
  invoice: 'gray',
  photo: 'pink',
  other: 'dark',
}

export interface DocumentRow {
  id: string
  title: string
  category: DocumentCategory
  document_date: string | null
  notes: string | null
  storage_path: string
  file_name: string
  mime_type: string | null
  size_bytes: number | null
  uploaded_by: string | null
  created_at: string
}

export interface LabResult {
  id: string
  document_id: string | null
  collected_on: string
  panel: string | null
  analyte: string
  value: number | null
  value_text: string | null
  unit: string | null
  ref_low: number | null
  ref_high: number | null
  notes: string | null
  created_at: string
}

export interface Note {
  id: string
  note_date: string
  title: string
  body: string
  tags: string[]
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface PetProfile {
  id: string
  name: string
  breed: string | null
  sex: string | null
  birth_date: string | null
  weight_kg: number | null
  conditions: string | null
  medications: string | null
  diet: string | null
  allergies: string | null
  vet_contacts: string | null
  summary: string | null
  updated_at: string
}

export interface AiThread {
  id: string
  title: string
  created_at: string
}

export interface AiSource {
  url: string
  title: string | null
}

export interface AiMessage {
  id: string
  thread_id: string
  role: 'user' | 'assistant'
  content: string
  status: 'streaming' | 'done' | 'error'
  document_ids: string[]
  include_labs: boolean
  include_notes: boolean
  sources: AiSource[]
  error: string | null
  created_at: string
}
