-- Date from the server, not the browser; no elevated trigger permissions.
create function public.central_touch_application_updated_at()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin new.updated_at := now(); return new; end;
$$;
revoke all on function public.central_touch_application_updated_at() from public, anon, authenticated;
create trigger central_touch_application_updated_at before update on public.applications
for each row execute function public.central_touch_application_updated_at();

-- Only the owner can read sync metadata. Clients cannot pretend a scan ran.
create table public.lupinha_sync_status (
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('Gmail','Outlook')),
  checked_at timestamptz not null default now(),
  mode text not null check (mode in ('Manual','Automática')),
  changes integer not null check (changes >= 0),
  primary key (user_id,source)
);
alter table public.lupinha_sync_status enable row level security;
revoke all on public.lupinha_sync_status from public, anon, authenticated;
grant select on public.lupinha_sync_status to authenticated;
grant select,insert,update on public.lupinha_sync_status to service_role;
create policy sync_status_own_read on public.lupinha_sync_status
  for select to authenticated using ((select auth.uid())=user_id);
