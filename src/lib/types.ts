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

export type CareCategory = 'feeding' | 'food_addition' | 'supplement' | 'medication' | 'preventive'
export type CareTiming =
  | 'am'
  | 'afternoon'
  | 'pm'
  | 'late'
  | 'am_pm'
  | 'three_times'
  | 'daily'
  | 'as_needed'
  | 'situational'
  | 'interval'

export const CARE_CATEGORY_LABELS: Record<CareCategory, string> = {
  feeding: 'Feeding',
  food_addition: 'Food add-in',
  supplement: 'Supplement',
  medication: 'Medication',
  preventive: 'Preventive',
}

export const CARE_TIMING_LABELS: Record<CareTiming, string> = {
  am: 'Morning',
  afternoon: 'Afternoon',
  pm: 'Dinner',
  late: 'Late night',
  am_pm: 'AM & PM',
  three_times: '3× daily',
  daily: 'Once daily',
  as_needed: 'As needed',
  situational: 'Situational',
  interval: 'Every N days',
}

export interface CareItem {
  id: string
  category: CareCategory
  name: string
  amount: string | null
  timing: CareTiming
  interval_days: number | null
  last_given: string | null
  purpose: string | null
  instructions: string | null
  status: 'active' | 'paused' | 'stopped'
  started_on: string | null
  stopped_on: string | null
  sort_order: number
  updated_at: string
}

export interface CarePlan {
  id: number
  diet_notes: string | null
  updated_at: string
}

export interface CareHistoryRow {
  id: number
  table_name: string
  item_id: string
  item_name: string | null
  action: 'insert' | 'update' | 'delete'
  old_data: Record<string, unknown> | null
  new_data: Record<string, unknown> | null
  changed_by_email: string | null
  changed_at: string
}

export type Meal = 'am' | 'afternoon' | 'pm' | 'late' | 'snack' | 'day'
export type Intake = 'all' | 'most' | 'half' | 'little' | 'none'

export const MEAL_LABELS: Record<Meal, string> = {
  am: 'Morning',
  afternoon: 'Afternoon',
  pm: 'Dinner',
  late: 'Late night',
  snack: 'Snacks / treats',
  day: 'Whole day',
}

export const INTAKE_LABELS: Record<Intake, string> = {
  all: 'Ate it all',
  most: 'Most',
  half: 'About half',
  little: 'A little',
  none: "Didn't eat",
}

export const INTAKE_COLORS: Record<Intake, string> = {
  all: 'teal',
  most: 'lime',
  half: 'yellow',
  little: 'orange',
  none: 'red',
}

export interface FeedingLog {
  id: string
  log_date: string
  meal: Meal
  intake: Intake | null
  amount_eaten: string | null
  substitution: string | null
  notes: string | null
  logged_by_email: string | null
  updated_at: string
}

export interface FamilyMember {
  email: string
  display_name: string | null
}
