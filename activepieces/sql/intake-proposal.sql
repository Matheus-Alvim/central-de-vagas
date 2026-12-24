-- Proposed migration. Apply only after a staging SQL test and review.
-- Isolated queue: no write to existing applications/opportunities.
begin;
create schema central_ingest;
revoke all on schema central_ingest from public, anon, authenticated;
grant usage on schema central_ingest to service_role;
create table central_ingest.events (
  owner_id uuid not null references auth.users(id),
  provider text not null check (provider in ('Gmail','Outlook')),
  event_key text not null check (event_key ~ '^[a-f0-9]{64}$'),
  company text not null check (char_length(company) between 1 and 200),
  role text not null check (char_length(role) between 1 and 200),
  status text not null check (status in ('Enviada','Teste','Entrevista','Encerrada','Revisar')),
  event_at timestamptz not null,
  ingested_at timestamptz not null default pg_catalog.now(),
  primary key(owner_id,provider,event_key)
);
alter table central_ingest.events enable row level security;
revoke all on table central_ingest.events from public, anon, authenticated, service_role;
grant select,insert on table central_ingest.events to service_role;
create function public.central_ingest_enqueue_v1(p_owner uuid,p_events jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare inserted_count integer;
begin
  if p_owner is null or p_events is null or pg_catalog.jsonb_typeof(p_events) <> 'array' or pg_catalog.jsonb_array_length(p_events)>100 then
    raise exception 'invalid batch';
  end if;
  -- Serialize capacity check for each owner. Intake never deletes or mutates existing rows.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,0));
  if (select pg_catalog.count(*) from central_ingest.events where owner_id=p_owner) + pg_catalog.jsonb_array_length(p_events)>10000 then
    raise exception 'queue capacity reached';
  end if;
  insert into central_ingest.events(owner_id,provider,event_key,company,role,status,event_at)
  select p_owner,e.source,e.event_key,e.company,e.role,e.status,e.event_at
  from pg_catalog.jsonb_to_recordset(p_events) as e(source text,event_key text,company text,role text,status text,event_at timestamptz)
  where e.event_at >= '2000-01-01'::timestamptz and e.event_at <= pg_catalog.now()+interval '5 minutes'
  on conflict(owner_id,provider,event_key) do nothing;
  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;
revoke all on function public.central_ingest_enqueue_v1(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.central_ingest_enqueue_v1(uuid,jsonb) to service_role;
commit;
