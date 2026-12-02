-- Four feedings a day: morning + afternoon share one portion, dinner + late night share the other.
alter table public.feeding_logs drop constraint feeding_logs_meal_check;
alter table public.feeding_logs add constraint feeding_logs_meal_check
  check (meal in ('am', 'afternoon', 'pm', 'late', 'snack', 'day'));

alter table public.care_items drop constraint care_items_timing_check;
alter table public.care_items add constraint care_items_timing_check
  check (timing in ('am', 'afternoon', 'pm', 'late', 'am_pm', 'three_times', 'daily', 'as_needed', 'situational', 'interval'));

update public.care_items
set name = 'Dinner feeding',
    amount = '8.8 oz canned food + 1/4 cup blended kibble (shared with late night)',
    instructions = 'One portion covers dinner and late night. He eats what he can at dinner and the rest is offered late at night.'
where name = 'PM feeding';

update public.care_items set name = 'Morning feeding' where name = 'AM feeding';

insert into public.care_items (category, name, amount, timing, instructions, status, sort_order)
select 'feeding', 'Late night feeding', 'Rest of the dinner portion (no extra food)', 'late',
       'Offer whatever is left of the dinner 8.8 oz canned + 1/4 cup kibble.', 'active', 35
where not exists (select 1 from public.care_items where name = 'Late night feeding');

update public.care_plan set diet_notes = 'Total daily amount: 17.6 oz canned food + 1/2 cup blended kibble (two portions).
Portion 1 (8.8 oz canned + 1/4 cup kibble) is shared between morning and afternoon: he eats what he can in the morning, the rest in the afternoon.
Portion 2 (8.8 oz canned + 1/4 cup kibble) is shared between dinner and late night: he eats what he can at dinner, the rest late at night.'
where id = 1;
