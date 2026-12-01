-- Run this once in the Supabase SQL editor if your database was created before recipe_favorites existed.
-- 9) Recipe favorites (Recipes tab: heart = 'like', bookmark = 'save')
-- One row per recipe per kind. recipe_id is text because it holds the API's recipe id (or an offline sample id).
-- `recipe` is a small snapshot (name, photo, macros, ingredient names) so the Favorites / Saved views work without the API.
create table public.recipe_favorites (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  recipe_id  text not null,
  kind       text not null check (kind in ('like','save')),
  recipe     jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id, kind)
);

alter table public.recipe_favorites enable row level security;
create policy "own recipe favorites" on public.recipe_favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());
