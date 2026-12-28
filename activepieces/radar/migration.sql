-- Only the Edge Function's server-side role may acquire a run or insert vetted jobs.
create schema if not exists lupinha_private;
revoke all on schema lupinha_private from public, anon, authenticated;
grant usage on schema lupinha_private to service_role;
create table lupinha_private.radar_runs (
  owner_id uuid not null references auth.users(id) on delete cascade,
  run_day date not null,
  attempts smallint not null check (attempts between 1 and 3),
  primary key(owner_id,run_day)
);
alter table lupinha_private.radar_runs enable row level security;
revoke all on lupinha_private.radar_runs from public,anon,authenticated;
grant select,insert,update on lupinha_private.radar_runs to service_role;

create function public.lupinha_radar_claim_v1(p_owner uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare permit_count integer;
begin
  insert into lupinha_private.radar_runs(owner_id,run_day,attempts)
  values (p_owner,(now() at time zone 'America/Sao_Paulo')::date,1)
  on conflict(owner_id,run_day) do update set attempts=lupinha_private.radar_runs.attempts+1
  where lupinha_private.radar_runs.attempts<3
  returning attempts into permit_count;
  return permit_count is not null;
end;
$$;
revoke all on function public.lupinha_radar_claim_v1(uuid) from public,anon,authenticated;
grant execute on function public.lupinha_radar_claim_v1(uuid) to service_role;

create function public.lupinha_radar_insert_v1(p_owner uuid,p_jobs jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if jsonb_typeof(p_jobs) is distinct from 'array' then raise exception 'invalid batch'; end if;
  if jsonb_array_length(p_jobs)>25 then raise exception 'invalid batch size'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_jobs) as j(value)
    where jsonb_typeof(j.value) <> 'object'
      or not (j.value ?& array['company','role','description','url','source','location','fit'])
      or exists(select 1 from jsonb_object_keys(j.value) as k(key) where k.key not in ('company','role','description','url','source','location','fit'))
      or exists(select 1 from jsonb_each(j.value) as t(key,value) where jsonb_typeof(t.value)<>'string')
      or length(j.value->>'company') not between 1 and 100
      or length(j.value->>'role') not between 1 and 180
      or length(j.value->>'description') not between 1 and 1800
      or length(j.value->>'location') not between 1 and 200
      or length(j.value->>'fit') not between 1 and 150
      or j.value->>'source' <> ('Lupinha • ' || (j.value->>'company'))
      or not (
        (j.value->>'company' = 'CI&T' and j.value->>'url' ~ '^https://jobs[.]lever[.]co/ciandt/[0-9a-fA-F-]{36}$')
        or (j.value->>'company' = 'Loadsmart' and j.value->>'url' ~ '^https://jobs[.]lever[.]co/loadsmart/[0-9a-fA-F-]{36}$')
        or (j.value->>'company' = 'Wellhub' and j.value->>'url' ~ '^https://job-boards[.]greenhouse[.]io/gympass/jobs/[0-9]{1,15}$')
        or (j.value->>'company' = 'Valtech' and j.value->>'url' ~ '^https://job-boards[.]greenhouse[.]io/valtech/jobs/[0-9]{1,15}$')
        or (j.value->>'company' = 'Grupo QuintoAndar' and j.value->>'url' ~ '^https://job-boards[.]greenhouse[.]io/quintoandar/jobs/[0-9]{1,15}$')
      )
  ) then raise exception 'invalid job'; end if;
  insert into public.opportunities(user_id,company,role,description,url,source,location,fit)
  select p_owner,j.company,j.role,j.description,j.url,j.source,j.location,j.fit
  from jsonb_to_recordset(p_jobs) as j(company text,role text,description text,url text,source text,location text,fit text)
  on conflict(user_id,url) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.lupinha_radar_insert_v1(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.lupinha_radar_insert_v1(uuid,jsonb) to service_role;

-- Fail the migration if public roles can execute the functions.
do $$
begin
  if has_function_privilege('anon','public.lupinha_radar_claim_v1(uuid)','EXECUTE')
    or has_function_privilege('authenticated','public.lupinha_radar_claim_v1(uuid)','EXECUTE')
    or has_function_privilege('anon','public.lupinha_radar_insert_v1(uuid,jsonb)','EXECUTE')
    or has_function_privilege('authenticated','public.lupinha_radar_insert_v1(uuid,jsonb)','EXECUTE')
    or not has_function_privilege('service_role','public.lupinha_radar_claim_v1(uuid)','EXECUTE')
    or not has_function_privilege('service_role','public.lupinha_radar_insert_v1(uuid,jsonb)','EXECUTE')
    or has_schema_privilege('anon','lupinha_private','USAGE')
    or has_schema_privilege('authenticated','lupinha_private','USAGE')
  then raise exception 'radar permission check failed'; end if;
end;
$$;
