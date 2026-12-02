-- Password sign-in: names for the login screen and an attempt log for lockout.

-- Login screen shows names only (never emails). `key` is an opaque handle the
-- family-auth function maps back to the account.
create or replace function public.login_names()
returns table (key text, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select md5(lower(fm.email)), coalesce(nullif(fm.display_name, ''), split_part(fm.email, '@', 1))
  from public.family_members fm
  order by fm.created_at, fm.email;
$$;
revoke all on function public.login_names() from public;
grant execute on function public.login_names() to anon, authenticated;

-- Written only by the family-auth function (service role). No policies = no client access.
create table public.login_attempts (
  id bigint generated always as identity primary key,
  who text not null,
  success boolean not null,
  ip text,
  attempted_at timestamptz not null default now()
);
create index login_attempts_recent_idx on public.login_attempts (attempted_at desc);
alter table public.login_attempts enable row level security;
