-- People lodging, join presence, and event info/map.
-- Run in the Supabase SQL Editor.

alter table public.participants
  add column if not exists stay_place text not null default '',
  add column if not exists stay_area text not null default '',
  add column if not exists stay_room text not null default '',
  add column if not exists stay_notes text not null default '';

alter table public.events
  add column if not exists address text not null default '',
  add column if not exists map_url text not null default '',
  add column if not exists info_body text not null default '';

drop function if exists public.list_event_people(uuid);

create or replace function public.list_event_people(p_event_id uuid)
returns table (
  id uuid,
  event_id uuid,
  display_name text,
  chat_id text,
  role public.participant_role,
  avatar_uri text,
  created_at timestamptz,
  requires_password boolean,
  stay_place text,
  stay_area text,
  stay_room text,
  stay_notes text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  if not (
    exists (
      select 1 from public.events e
      where e.id = p_event_id and e.host_id = auth.uid()
    )
    or exists (
      select 1 from public.guest_links gl
      where gl.user_id = auth.uid() and gl.event_id = p_event_id
    )
  ) then
    raise exception 'Not allowed';
  end if;

  return query
  select
    p.id,
    p.event_id,
    p.display_name,
    p.chat_id,
    p.role,
    p.avatar_uri,
    p.created_at,
    (p.password_hash is not null) as requires_password,
    coalesce(p.stay_place, ''),
    coalesce(p.stay_area, ''),
    coalesce(p.stay_room, ''),
    coalesce(p.stay_notes, '')
  from public.participants p
  where p.event_id = p_event_id
  order by lower(p.display_name);
end;
$$;

grant execute on function public.list_event_people(uuid) to anon, authenticated;

create or replace function public.list_event_presence(p_event_id uuid)
returns table (participant_id uuid)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  if not (
    exists (
      select 1 from public.events e
      where e.id = p_event_id and e.host_id = auth.uid()
    )
    or exists (
      select 1 from public.guest_links gl
      where gl.user_id = auth.uid() and gl.event_id = p_event_id
    )
  ) then
    raise exception 'Not allowed';
  end if;

  return query
  select gl.participant_id
  from public.guest_links gl
  where gl.event_id = p_event_id;
end;
$$;

grant execute on function public.list_event_presence(uuid) to anon, authenticated;

create or replace function public.update_participant_stay(
  p_participant_id uuid,
  p_stay_place text,
  p_stay_area text,
  p_stay_room text,
  p_stay_notes text
)
returns public.participants
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.participants;
begin
  select * into row from public.participants where id = p_participant_id;
  if row.id is null then
    raise exception 'Person not found';
  end if;
  if not public.can_manage_event(row.event_id) then
    raise exception 'Not allowed';
  end if;

  update public.participants
  set
    stay_place = coalesce(trim(p_stay_place), ''),
    stay_area = coalesce(trim(p_stay_area), ''),
    stay_room = coalesce(trim(p_stay_room), ''),
    stay_notes = coalesce(trim(p_stay_notes), '')
  where id = p_participant_id
  returning * into row;

  return row;
end;
$$;

grant execute on function public.update_participant_stay(uuid, text, text, text, text) to authenticated;

create or replace function public.update_event_info(
  p_event_id uuid,
  p_address text,
  p_map_url text,
  p_info_body text
)
returns public.events
language plpgsql
security definer
set search_path = public
as $$
declare
  row public.events;
begin
  if not public.can_manage_event(p_event_id) then
    raise exception 'Not allowed';
  end if;

  update public.events
  set
    address = coalesce(trim(p_address), ''),
    map_url = coalesce(trim(p_map_url), ''),
    info_body = coalesce(p_info_body, '')
  where id = p_event_id
  returning * into row;

  return row;
end;
$$;

grant execute on function public.update_event_info(uuid, text, text, text) to authenticated;

notify pgrst, 'reload schema';
