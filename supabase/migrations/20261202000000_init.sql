-- Goose Health: schema, access control and storage.
-- Access model: only emails listed in public.family_members can sign up,
-- and every table/bucket is readable and writable only by those users.

-- ---------------------------------------------------------------- allowlist
create table public.family_members (
  email text primary key,
  display_name text,
  created_at timestamptz not null default now()
);
alter table public.family_members enable row level security;

create or replace function public.is_family()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.family_members fm
    where lower(fm.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_family() from public, anon;
grant execute on function public.is_family() to authenticated;

create policy "family can read members" on public.family_members
  for select to authenticated using (public.is_family());

-- Block sign-ups from anyone not on the allowlist.
create or replace function public.enforce_family_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.family_members fm where lower(fm.email) = lower(new.email)
  ) then
    raise exception 'Sign-ups are limited to invited family members';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_family_signup() from public, anon, authenticated;
create trigger enforce_family_signup
  before insert on auth.users
  for each row execute function public.enforce_family_signup();

-- ------------------------------------------------------------ shared helper
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ------------------------------------------------------------- pet profile
create table public.pet_profile (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Goose',
  breed text,
  sex text,
  birth_date date,
  weight_kg numeric,
  conditions text,       -- diagnoses and active problems
  medications text,      -- current meds, doses, supplements
  diet text,
  allergies text,
  vet_contacts text,
  summary text,          -- free-form history the AI should always know
  updated_by uuid default auth.uid() references auth.users on delete set null,
  updated_at timestamptz not null default now()
);
create trigger pet_profile_touch before update on public.pet_profile
  for each row execute function public.touch_updated_at();

-- --------------------------------------------------------------- documents
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'other'
    check (category in ('lab', 'vet_record', 'imaging', 'prescription', 'research', 'invoice', 'photo', 'other')),
  document_date date,
  notes text,
  storage_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index documents_date_idx on public.documents (document_date desc nulls last, created_at desc);

-- ------------------------------------------------------------- lab results
create table public.lab_results (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references public.documents on delete set null,
  collected_on date not null,
  panel text,            -- e.g. Chemistry, CBC, Urinalysis, SDMA
  analyte text not null, -- e.g. ALT, Creatinine, HCT
  value numeric,
  value_text text,       -- for non-numeric results ("2+", "negative")
  unit text,
  ref_low numeric,
  ref_high numeric,
  notes text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index lab_results_analyte_idx on public.lab_results (lower(analyte), collected_on);

-- -------------------------------------------------------------------- notes
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  note_date date not null default current_date,
  title text not null,
  body text not null default '',
  tags text[] not null default '{}',
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger notes_touch before update on public.notes
  for each row execute function public.touch_updated_at();

-- --------------------------------------------------------------- AI research
create table public.ai_threads (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.ai_threads on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '',
  status text not null default 'done' check (status in ('streaming', 'done', 'error')),
  document_ids uuid[] not null default '{}',
  include_labs boolean not null default true,
  include_notes boolean not null default true,
  sources jsonb not null default '[]',
  error text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ai_messages_thread_idx on public.ai_messages (thread_id, created_at);
create trigger ai_messages_touch before update on public.ai_messages
  for each row execute function public.touch_updated_at();

-- --------------------------------------------------------- row level security
do $$
declare t text;
begin
  foreach t in array array['pet_profile', 'documents', 'lab_results', 'notes', 'ai_threads', 'ai_messages']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "family full access" on public.%I for all to authenticated using (public.is_family()) with check (public.is_family())',
      t
    );
  end loop;
end $$;

-- ------------------------------------------------------------------ storage
insert into storage.buckets (id, name, public, file_size_limit)
values ('goose-files', 'goose-files', false, 52428800)
on conflict (id) do nothing;

create policy "family read goose-files" on storage.objects
  for select to authenticated using (bucket_id = 'goose-files' and public.is_family());
create policy "family upload goose-files" on storage.objects
  for insert to authenticated with check (bucket_id = 'goose-files' and public.is_family());
create policy "family update goose-files" on storage.objects
  for update to authenticated using (bucket_id = 'goose-files' and public.is_family());
create policy "family delete goose-files" on storage.objects
  for delete to authenticated using (bucket_id = 'goose-files' and public.is_family());

-- Seed a single profile row for Goose.
insert into public.pet_profile (name) values ('Goose');
