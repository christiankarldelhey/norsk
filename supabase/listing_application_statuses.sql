create table if not exists public.listing_application_statuses (
  listing_id text primary key check (char_length(listing_id) > 0 and char_length(listing_id) <= 300),
  status text not null check (status in ('applied', 'in_progress', 'rejected')),
  updated_at timestamptz not null default now()
);

alter table public.listing_application_statuses enable row level security;

drop policy if exists "listing_application_statuses_select_shared" on public.listing_application_statuses;
create policy "listing_application_statuses_select_shared"
  on public.listing_application_statuses
  for select
  to anon, authenticated
  using (true);

drop policy if exists "listing_application_statuses_insert_shared" on public.listing_application_statuses;
create policy "listing_application_statuses_insert_shared"
  on public.listing_application_statuses
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "listing_application_statuses_update_shared" on public.listing_application_statuses;
create policy "listing_application_statuses_update_shared"
  on public.listing_application_statuses
  for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "listing_application_statuses_delete_shared" on public.listing_application_statuses;
create policy "listing_application_statuses_delete_shared"
  on public.listing_application_statuses
  for delete
  to anon, authenticated
  using (true);

grant select, insert, update, delete on public.listing_application_statuses to anon, authenticated;
