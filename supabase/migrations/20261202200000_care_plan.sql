-- Diet & medications: the shared, current care plan with a full change log.

create table public.care_items (
  id uuid primary key default gen_random_uuid(),
  category text not null
    check (category in ('feeding', 'food_addition', 'supplement', 'medication', 'preventive')),
  name text not null,
  amount text,               -- "8.8 oz canned + 1/4 cup blended kibble", "75 mg"
  timing text not null default 'daily'
    check (timing in ('am', 'afternoon', 'pm', 'am_pm', 'three_times', 'daily', 'as_needed', 'situational', 'interval')),
  interval_days int,         -- for preventives, e.g. 30
  last_given date,           -- for preventives
  purpose text,
  instructions text,
  status text not null default 'active' check (status in ('active', 'paused', 'stopped')),
  started_on date,
  stopped_on date,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users on delete set null
);
create index care_items_category_idx on public.care_items (category, sort_order);

create table public.care_plan (
  id int primary key default 1 check (id = 1),
  diet_notes text,           -- daily totals, food brand, general feeding rules
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users on delete set null
);

create table public.care_history (
  id bigint generated always as identity primary key,
  table_name text not null,
  item_id text not null,
  item_name text,
  action text not null check (action in ('insert', 'update', 'delete')),
  old_data jsonb,
  new_data jsonb,
  changed_by_email text,
  changed_at timestamptz not null default now()
);
create index care_history_changed_at_idx on public.care_history (changed_at desc);

create or replace function public.care_set_updated()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  new.updated_by = auth.uid();
  return new;
end;
$$;

create or replace function public.log_care_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  old_j jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_j jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  -- Skip updates that only touched bookkeeping columns.
  if tg_op = 'UPDATE'
     and (old_j - 'updated_at' - 'updated_by') = (new_j - 'updated_at' - 'updated_by') then
    return new;
  end if;
  insert into public.care_history (table_name, item_id, item_name, action, old_data, new_data, changed_by_email)
  values (
    tg_table_name,
    coalesce(new_j ->> 'id', old_j ->> 'id'),
    coalesce(new_j ->> 'name', old_j ->> 'name', 'Diet notes'),
    lower(tg_op),
    old_j,
    new_j,
    auth.jwt() ->> 'email'
  );
  return coalesce(new, old);
end;
$$;
revoke all on function public.log_care_change() from public, anon, authenticated;
revoke all on function public.care_set_updated() from public, anon, authenticated;

create trigger care_items_updated before update on public.care_items
  for each row execute function public.care_set_updated();
create trigger care_plan_updated before update on public.care_plan
  for each row execute function public.care_set_updated();
create trigger care_items_log after insert or update or delete on public.care_items
  for each row execute function public.log_care_change();
create trigger care_plan_log after insert or update on public.care_plan
  for each row execute function public.log_care_change();

alter table public.care_items enable row level security;
alter table public.care_plan enable row level security;
alter table public.care_history enable row level security;
create policy "family full access" on public.care_items
  for all to authenticated using (public.is_family()) with check (public.is_family());
create policy "family full access" on public.care_plan
  for all to authenticated using (public.is_family()) with check (public.is_family());
-- History is append-only from the trigger; family can read it.
create policy "family can read history" on public.care_history
  for select to authenticated using (public.is_family());

-- ---------------------------------------------------------- feeding log
-- One row per feeding per day: did he eat, how much, what was substituted.
create table public.feeding_logs (
  id uuid primary key default gen_random_uuid(),
  log_date date not null default current_date,
  meal text not null check (meal in ('am', 'afternoon', 'pm', 'snack', 'day')),
  intake text check (intake in ('all', 'most', 'half', 'little', 'none')),
  amount_eaten text,         -- free text, e.g. "1 of 2 meals, about 6 oz"
  substitution text,         -- what was given instead of the plan, if anything
  notes text,
  logged_by_email text default (auth.jwt() ->> 'email'),
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (log_date, meal)
);
create index feeding_logs_date_idx on public.feeding_logs (log_date desc);
create trigger feeding_logs_touch before update on public.feeding_logs
  for each row execute function public.touch_updated_at();
alter table public.feeding_logs enable row level security;
create policy "family full access" on public.feeding_logs
  for all to authenticated using (public.is_family()) with check (public.is_family());
