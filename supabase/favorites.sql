create table if not exists public.favorites (
  listing_id text primary key check (char_length(listing_id) > 0 and char_length(listing_id) <= 300),
  created_at timestamptz not null default now()
);

alter table public.favorites enable row level security;

drop policy if exists "favorites_select_shared" on public.favorites;
create policy "favorites_select_shared"
  on public.favorites
  for select
  to anon, authenticated
  using (true);

drop policy if exists "favorites_insert_shared" on public.favorites;
create policy "favorites_insert_shared"
  on public.favorites
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "favorites_delete_shared" on public.favorites;
create policy "favorites_delete_shared"
  on public.favorites
  for delete
  to anon, authenticated
  using (true);

grant select, insert, delete on public.favorites to anon, authenticated;
