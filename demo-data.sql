-- CalorieTracker+  |  SAMPLE DATA for screenshots and user testing (optional)
-- Fills ONE test account with 30 days of meals, water and weigh-ins so Analytics, Meal History and
-- the exports have something real-looking to show.
--
-- HOW TO USE
--  1. In the app, sign up a separate TEST account (do not use your real one) and log in once.
--  2. Put that account's email below, then run this in Supabase: SQL Editor -> New query -> Run.
--  3. To remove it later, run the DELETE lines at the bottom (they only touch this test account).
--
-- When you use these screenshots in a report, say they were taken with sample data.

do $$
declare
  v_email text := 'tester@example.com';   -- <<< CHANGE THIS to your test account's email
  v_uid   uuid;
  d       int;
begin
  select p.id into v_uid from public.profiles p join auth.users u on u.id = p.id where u.email = v_email;
  if v_uid is null then
    raise exception 'No profile found for %. Sign up and log in with that email first.', v_email;
  end if;

  for d in 0..29 loop
    if d % 9 = 4 then continue; end if;   -- skip a few days so the calendar is not all full
    insert into public.meals (user_id, eaten_on, slot, name, kcal, carbs_g, protein_g, fats_g) values
      (v_uid, current_date - d, 'Breakfast', 'Oatmeal with Berries',        320 + (d * 7 % 60),  55, 12,  6),
      (v_uid, current_date - d, 'Lunch',     'Chicken Adobo with Rice',     640 + (d * 13 % 90), 70, 38, 20),
      (v_uid, current_date - d, 'Snack',     'Banana and Peanut Butter',    220 + (d * 5 % 40),  30,  6,  9),
      (v_uid, current_date - d, 'Dinner',    case when d % 2 = 0 then 'Grilled Fish with Vegetables' else 'Sinigang na Baboy' end,
                                                                             520 + (d * 11 % 120), 45, 36, 18);
    insert into public.water_logs (user_id, logged_on, ml) values
      (v_uid, current_date - d, 500), (v_uid, current_date - d, 750), (v_uid, current_date - d, 600 + (d % 4) * 150);
  end loop;

  -- a weigh-in every third day, slowly trending down
  for d in 0..29 loop
    if d % 3 = 0 then
      insert into public.weigh_ins (user_id, logged_on, weight_kg) values (v_uid, current_date - d, round((60.0 + d * 0.06)::numeric, 1))
      on conflict (user_id, logged_on) do nothing;
    end if;
  end loop;
end $$;

-- ---- REMOVE the sample data again (edit the email, then run) ----
-- delete from public.meals      where user_id = (select id from auth.users where email = 'tester@example.com') and eaten_on >= current_date - 29;
-- delete from public.water_logs where user_id = (select id from auth.users where email = 'tester@example.com') and logged_on >= current_date - 29;
-- delete from public.weigh_ins  where user_id = (select id from auth.users where email = 'tester@example.com') and logged_on >= current_date - 29;
