-- Reliability pass: validate data at the database so a bad value can't be
-- saved from any screen, and record who last changed each feeding entry.

-- Feeding log -------------------------------------------------------------
alter table public.feeding_logs
  add constraint feeding_logs_date_sane check (log_date between date '2000-01-01' and current_date + 1),
  add constraint feeding_logs_text_len check (
    coalesce(length(amount_eaten), 0) <= 2000
    and coalesce(length(substitution), 0) <= 2000
    and coalesce(length(notes), 0) <= 5000
  );

-- The person shown on an entry is whoever last saved it, taken from their
-- sign-in rather than from what the browser sends.
create or replace function public.feeding_logs_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.logged_by_email := coalesce(auth.jwt() ->> 'email', new.logged_by_email);
  return new;
end;
$$;
create trigger feeding_logs_stamp before insert or update on public.feeding_logs
  for each row execute function public.feeding_logs_stamp();

-- Labs ----------------------------------------------------------------------
alter table public.lab_results
  add constraint lab_results_analyte_present check (length(trim(analyte)) > 0),
  add constraint lab_results_range_order check (ref_low is null or ref_high is null or ref_low <= ref_high),
  add constraint lab_results_date_sane check (collected_on between date '1990-01-01' and current_date + 1);

-- Notes and documents -------------------------------------------------------
alter table public.notes
  add constraint notes_title_present check (length(trim(title)) > 0 and length(title) <= 300),
  add constraint notes_body_len check (length(body) <= 100000);

alter table public.documents
  add constraint documents_title_present check (length(trim(title)) > 0 and length(title) <= 300),
  add constraint documents_size_sane check (size_bytes is null or size_bytes between 0 and 52428800);

-- Profile and care plan ------------------------------------------------------
alter table public.pet_profile
  add constraint pet_profile_weight_sane check (weight_kg is null or (weight_kg > 0 and weight_kg < 150));

alter table public.care_items
  add constraint care_items_name_present check (length(trim(name)) > 0 and length(name) <= 200),
  add constraint care_items_interval_sane check (interval_days is null or interval_days between 1 and 3650);

-- Lockout lookups filter on who + time.
create index if not exists login_attempts_who_idx on public.login_attempts (who, attempted_at desc);
