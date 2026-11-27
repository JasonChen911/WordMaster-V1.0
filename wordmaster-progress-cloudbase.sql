begin;

create table public.wordmaster_progress_backup_v1 (
  uid text primary key,
  revision text not null check (revision ~ '^[a-f0-9]{32}$'),
  payload text not null check (octet_length(payload) between 1 and 2097152),
  updated_at timestamptz not null default now()
);

alter table public.wordmaster_progress_backup_v1 enable row level security;
revoke all on public.wordmaster_progress_backup_v1 from public, anon, authenticated;
grant select on public.wordmaster_progress_backup_v1 to authenticated;
grant insert (uid, revision, payload), update (revision, payload) on public.wordmaster_progress_backup_v1 to authenticated;

create policy wordmaster_progress_read on public.wordmaster_progress_backup_v1
  for select to authenticated using (uid = (select auth.uid())::text);
create policy wordmaster_progress_insert on public.wordmaster_progress_backup_v1
  for insert to authenticated with check (uid = (select auth.uid())::text);
create policy wordmaster_progress_update on public.wordmaster_progress_backup_v1
  for update to authenticated using (uid = (select auth.uid())::text)
  with check (uid = (select auth.uid())::text);

create function public.wordmaster_progress_touch_v1() returns trigger
  language plpgsql set search_path = pg_catalog as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.wordmaster_progress_touch_v1() from public, anon, authenticated;
create trigger wordmaster_progress_touch before update on public.wordmaster_progress_backup_v1
  for each row execute function public.wordmaster_progress_touch_v1();

commit;
