-- Seed: diet from the handwritten "Goose's Daily Rations" sheet (Dec 2, 2026)
-- and medications from the profile's 11/25/26 visit notes.
-- Seed rows are the baseline, so don't log them as changes.
alter table public.care_items disable trigger care_items_log;
alter table public.care_plan disable trigger care_plan_log;

insert into public.care_plan (id, diet_notes) values (1,
'Total daily amount: 2 cans + 3/4 cup kibble.
Each feeding is split into 2 smaller meals.')
on conflict (id) do nothing;

insert into public.care_items (category, name, amount, timing, interval_days, last_given, purpose, instructions, status, sort_order) values
  ('feeding', 'AM feeding', '8.8 oz canned food + 1/4 cup blended kibble', 'am', null, null, null, 'Split into 2 meals', 'active', 10),
  ('feeding', 'Afternoon feeding', '8.8 oz canned food + 1/4 cup blended kibble', 'afternoon', null, null, null, 'Split into 2 meals', 'active', 20),
  ('feeding', 'PM feeding', '8.8 oz canned food + 1/4 cup blended kibble', 'pm', null, null, null, 'Split into 2 meals', 'active', 30),
  ('supplement', 'FortiFlora Synbiotic Pro', '1 packet', 'pm', null, null, 'Probiotic', 'Add to the PM feeding', 'active', 40),
  ('food_addition', 'Pumpkin', 'Small amount', 'as_needed', null, null, 'Encourage eating / stool', null, 'active', 50),
  ('food_addition', 'Goat''s milk', 'Small amount', 'as_needed', null, null, 'Encourage eating', null, 'active', 60),

  ('medication', 'Carprofen', '75 mg', 'am_pm', null, null, 'Arthritis pain and inflammation', 'Twice daily (BID)', 'active', 100),
  ('medication', 'Gabapentin', '300 mg', 'three_times', null, null, 'Arthritis / nerve pain', 'Three times daily (TID)', 'active', 110),
  ('medication', 'Paroxetine', '30 mg', 'daily', null, null, 'Anxiety', 'Once daily (SID)', 'active', 120),
  ('supplement', 'Fish oil (500 mg EPA / 250 mg DHA)', '1 capsule AM, 2 capsules PM', 'am_pm', null, null, 'Joint support', null, 'active', 130),
  ('supplement', 'ProDen PlaqueOff', '3 scoops', 'daily', null, null, 'Dental', null, 'active', 140),
  ('medication', 'Famotidine', '30 mg', 'as_needed', null, null, 'Stomach / appetite', 'Started during doxycycline for poor appetite', 'active', 150),
  ('medication', 'Sileo', 'Per label', 'situational', null, null, 'Noise anxiety', 'Works well for fireworks; not enough for car rides or vet visits', 'active', 160),
  ('medication', 'Trazodone', '100 mg', 'situational', null, null, 'Situational anxiety', 'Dispensed 10/6/26; "okay in the past but not great"', 'active', 170),

  ('preventive', 'Interceptor Plus', '1 chew', 'interval', 30, '2026-11-04', 'Heartworm and intestinal parasites', null, 'active', 200),
  ('preventive', 'Bravecto', '1 chew', 'interval', 84, '2026-09-04', 'Fleas and ticks', 'Chew lasts 12 weeks; change the interval if you use a different form', 'active', 210);

alter table public.care_items enable trigger care_items_log;
alter table public.care_plan enable trigger care_plan_log;
