-- CalorieTracker+  |  Feedback, Inquiries and Admin role
-- Run ONCE in Supabase: SQL Editor -> New query -> paste everything -> Run.
-- (Safe to run again: it uses "if not exists" / "or replace" / "drop ... if exists".)

-- ============================================================
-- 1) Admin role
-- ============================================================
alter table public.profiles
  add column if not exists role text not null default 'user' check (role in ('user','admin'));

-- true when the signed-in user is an admin (security definer so it can read profiles without RLS recursion)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Users can edit their own profile, so without this guard they could make THEMSELVES admin.
-- The guard blocks it: only an admin (or you, in the SQL Editor / Table Editor) can set a role.
create or replace function public.guard_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null and not public.is_admin() then new.role := 'user'; end if;
  elsif new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only an admin can change roles';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role before insert or update on public.profiles
for each row execute function public.guard_role();

-- admins may read every profile (needed to show names next to feedback / questions)
drop policy if exists "admin reads profiles" on public.profiles;
create policy "admin reads profiles" on public.profiles for select using (public.is_admin());

-- ============================================================
-- 2) Feedback (the "Share Your Feedback" form)
-- ============================================================
create table if not exists public.feedback (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.profiles(id) on delete set null,   -- empty when sent from the login screen
  ref        text,                                                     -- e.g. FB-94821-CT, shown to the user
  rating     int  not null check (rating between 1 and 5),
  areas      text[] not null default '{}',
  message    text not null default '' check (char_length(message) <= 2000),
  status     text not null default 'new' check (status in ('new','reviewed')),
  created_at timestamptz not null default now()
);
create index if not exists feedback_created on public.feedback (created_at desc);

alter table public.feedback enable row level security;

drop policy if exists "anyone can send feedback" on public.feedback;
create policy "anyone can send feedback" on public.feedback for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());
drop policy if exists "read own feedback or admin" on public.feedback;
create policy "read own feedback or admin" on public.feedback for select
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists "admin updates feedback" on public.feedback;
create policy "admin updates feedback" on public.feedback for update
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin deletes feedback" on public.feedback;
create policy "admin deletes feedback" on public.feedback for delete using (public.is_admin());

-- ============================================================
-- 3) Inquiries (users ask a question, an admin answers)
-- ============================================================
create table if not exists public.inquiries (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  subject    text not null check (char_length(subject) between 1 and 120),
  message    text not null check (char_length(message) between 1 and 2000),
  status     text not null default 'open' check (status in ('open','answered')),
  reply      text check (char_length(reply) <= 2000),
  replied_by uuid references public.profiles(id) on delete set null,
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists inquiries_user on public.inquiries (user_id, created_at desc);
create index if not exists inquiries_status on public.inquiries (status, created_at desc);

alter table public.inquiries enable row level security;

drop policy if exists "user asks a question" on public.inquiries;
create policy "user asks a question" on public.inquiries for insert to authenticated
  with check (user_id = auth.uid() and status = 'open' and reply is null);
drop policy if exists "read own inquiries or admin" on public.inquiries;
create policy "read own inquiries or admin" on public.inquiries for select
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists "admin answers inquiries" on public.inquiries;
create policy "admin answers inquiries" on public.inquiries for update
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin deletes inquiries" on public.inquiries;
create policy "admin deletes inquiries" on public.inquiries for delete using (public.is_admin());

-- ============================================================
-- 4) Admin monitoring (totals across ALL users; only admins can call these)
-- ============================================================
create or replace function public.admin_stats() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  return json_build_object(
    'users',          (select count(*) from public.profiles),
    'new_users_7d',   (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
    'active_today',   (select count(distinct user_id) from public.daily_activity where day = current_date),
    'active_7d',      (select count(distinct user_id) from public.daily_activity where day >= current_date - 6),
    'meals',          (select count(*) from public.meals),
    'meals_today',    (select count(*) from public.meals where eaten_on = current_date),
    'feedback',       (select count(*) from public.feedback),
    'new_feedback',   (select count(*) from public.feedback where status = 'new'),
    'avg_rating',     (select round(avg(rating)::numeric, 1) from public.feedback),
    'open_inquiries', (select count(*) from public.inquiries where status = 'open')
  );
end $$;

create or replace function public.admin_users()
returns table (user_id uuid, name text, user_role text, joined_at timestamptz, meal_count bigint, last_active date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  return query
    select p.id, p.full_name, p.role, p.created_at,
           (select count(*) from public.meals m where m.user_id = p.id),
           (select max(a.day) from public.daily_activity a where a.user_id = p.id)
    from public.profiles p
    order by p.created_at desc
    limit 100;
end $$;

revoke all on function public.admin_stats() from public, anon;
revoke all on function public.admin_users() from public, anon;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_users() to authenticated;

-- ============================================================
-- 5) Make YOURSELF an admin (edit the email, then run this one line)
-- ============================================================
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
