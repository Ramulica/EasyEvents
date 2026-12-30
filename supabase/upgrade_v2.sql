-- EasyEvents upgrade v2 — profiles, rooming, waitlists, info cards, file attachments,
-- tighter multi-tenant security, plan limits and lighter chat loading.
--
-- HOW TO RUN
--   Existing project: Supabase → SQL Editor → paste this whole file → Run.
--   (If you never ran supabase/fix_roles_step1_enum.sql, run that one first.)
--   New project: run supabase/schema.sql first, then this file.
--
-- This file replaces every earlier supabase/fix_*.sql. It is safe to run again.

do $$
begin
  if not exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'participant_role' and e.enumlabel = 'admin'
  ) then
    raise exception 'Run supabase/fix_roles_step1_enum.sql first, then run this file again.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Tables and columns
-- ---------------------------------------------------------------------------

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  owner_user_id uuid not null references public.profiles(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro', 'enterprise')),
  created_at timestamptz not null default now()
);

create table if not exists public.tenant_members (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

-- What each membership plan allows. Edit the rows to change limits; null = unlimited.
create table if not exists public.plan_limits (
  plan text primary key,
  max_events int,
  max_people_per_event int,
  max_storage_mb int,
  max_file_mb int not null default 10
);

insert into public.plan_limits (plan, max_events, max_people_per_event, max_storage_mb, max_file_mb) values
  ('free', 10, 200, 250, 10),
  ('pro', 100, 1000, 5000, 25),
  ('enterprise', null, null, null, 25)
on conflict (plan) do nothing;

alter table public.profiles
  add column if not exists tenant_id uuid references public.tenants(id) on delete set null;

alter table public.events
  add column if not exists tenant_id uuid references public.tenants(id) on delete cascade,
  add column if not exists address text not null default '',
  add column if not exists map_url text not null default '',
  add column if not exists info_body text not null default '',
  add column if not exists venue_name text not null default '',
  add column if not exists contact_name text not null default '',
  add column if not exists contact_phone text not null default '',
  add column if not exists cover_path text not null default '',
  add column if not exists has_password boolean generated always as (password_hash is not null) stored;

alter table public.participants
  add column if not exists stay_place text not null default '',
  add column if not exists stay_area text not null default '',
  add column if not exists stay_room text not null default '',
  add column if not exists stay_notes text not null default '',
  add column if not exists group_name text not null default '',
  add column if not exists about text not null default '',
  add column if not exists phone text not null default '',
  add column if not exists email text not null default '',
  add column if not exists share_contact boolean not null default false,
  add column if not exists dietary text not null default '',
  add column if not exists medical_notes text not null default '',
  add column if not exists emergency_name text not null default '',
  add column if not exists emergency_phone text not null default '',
  add column if not exists arrival_at timestamptz,
  add column if not exists departure_at timestamptz,
  add column if not exists host_notes text not null default '',
  add column if not exists checked_in_at timestamptz,
  add column if not exists has_password boolean generated always as (password_hash is not null) stored;

alter table public.guest_links
  add column if not exists last_seen_at timestamptz not null default now();

alter table public.activities
  add column if not exists category text not null default 'general',
  add column if not exists meeting_point text not null default '',
  add column if not exists bring text not null default '',
  add column if not exists leader text not null default '',
  add column if not exists requires_booking boolean not null default true,
  add column if not exists cancelled_at timestamptz,
  add column if not exists updated_at timestamptz;

alter table public.bookings
  add column if not exists status text not null default 'confirmed';

do $$
begin
  alter table public.bookings
    add constraint bookings_status_check check (status in ('confirmed', 'waitlist'));
exception when duplicate_object then null;
end $$;

alter table public.announcements
  add column if not exists pinned boolean not null default false,
  add column if not exists updated_at timestamptz,
  add column if not exists created_by_participant_id uuid references public.participants(id) on delete set null;

alter table public.conversations
  add column if not exists title text,
  add column if not exists created_by_participant_id uuid references public.participants(id) on delete set null,
  add column if not exists is_main boolean not null default false;

alter table public.conversation_members
  add column if not exists last_read_at timestamptz default now();

alter table public.messages
  add column if not exists deleted_at timestamptz;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  ref_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- Guide cards shown in the Info tab (Wi-Fi, transport, rules, what to bring, ...)
create table if not exists public.info_cards (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  category text not null default 'general',
  title text not null,
  body text not null default '',
  link_url text not null default '',
  pinned boolean not null default false,
  sort_order int not null default 0,
  created_by_participant_id uuid references public.participants(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

-- Files (PDFs, images, documents) attached to a guide card, an update, an activity or a message.
-- The bytes live in the private storage bucket "event-files"; this table is the index.
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  owner_type text not null check (owner_type in ('info_card', 'announcement', 'activity', 'message')),
  owner_id uuid not null,
  conversation_id uuid references public.conversations(id) on delete cascade,
  path text not null unique,
  name text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0,
  created_by_participant_id uuid references public.participants(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Failed password attempts, used to slow down guessing.
create table if not exists public.auth_attempts (
  id bigint generated always as identity primary key,
  scope text not null,
  target uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists tenants_owner_idx on public.tenants(owner_user_id);
create index if not exists events_tenant_idx on public.events(tenant_id);
create index if not exists events_host_idx on public.events(host_id);
create index if not exists profiles_tenant_idx on public.profiles(tenant_id);
create index if not exists guest_links_participant_idx on public.guest_links(participant_id);
create index if not exists bookings_participant_idx on public.bookings(participant_id);
create index if not exists activities_event_start_idx on public.activities(event_id, starts_at);
create index if not exists announcements_event_idx on public.announcements(event_id, created_at desc);
create index if not exists conversations_event_idx on public.conversations(event_id);
create index if not exists conversation_members_participant_idx on public.conversation_members(participant_id);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id, created_at desc);
create index if not exists chat_invites_to_idx on public.chat_invites(to_participant_id);
create index if not exists chat_invites_from_idx on public.chat_invites(from_participant_id);
create index if not exists notifications_participant_idx on public.notifications(participant_id, created_at desc);
create index if not exists info_cards_event_idx on public.info_cards(event_id, sort_order);
create index if not exists attachments_owner_idx on public.attachments(owner_type, owner_id);
create index if not exists attachments_event_idx on public.attachments(event_id);
create index if not exists auth_attempts_lookup_idx on public.auth_attempts(scope, target, created_at);

-- One "Everyone" conversation per event, marked explicitly so custom groups never get mixed up with it.
update public.conversations c
set is_main = true
where c.is_group
  and not c.is_main
  and not exists (
    select 1 from public.conversations c2 where c2.event_id = c.event_id and c2.is_main
  )
  and c.id = (
    select c3.id
    from public.conversations c3
    where c3.event_id = c.event_id and c3.is_group
    order by (c3.title is not null), c3.created_at, c3.id
    limit 1
  );

create unique index if not exists conversations_one_main_idx
  on public.conversations(event_id) where is_main;

insert into public.conversation_members (conversation_id, participant_id)
select c.id, p.id
from public.conversations c
join public.participants p on p.event_id = c.event_id
where c.is_main
on conflict do nothing;

-- Group chats now use the unread badge instead of one bell notification per message;
-- clear the old ones so the bell is not full of stale chat lines.
update public.notifications n
set read_at = now()
where n.kind = 'message'
  and n.read_at is null
  and exists (select 1 from public.conversations c where c.id = n.ref_id and c.is_group);

-- ---------------------------------------------------------------------------
-- 2. Permission helpers
-- ---------------------------------------------------------------------------

create or replace function public.current_guest_participant_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select participant_id from public.guest_links where user_id = auth.uid();
$$;

create or replace function public.current_guest_event_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select event_id from public.guest_links where user_id = auth.uid();
$$;

create or replace function public.is_event_host(p_event_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.events e
    where e.id = p_event_id and e.host_id = auth.uid()
  );
$$;

create or replace function public.is_event_member(p_event_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    public.is_event_host(p_event_id)
    or exists(
      select 1 from public.guest_links gl
      where gl.user_id = auth.uid() and gl.event_id = p_event_id
    );
$$;

create or replace function public.can_manage_event(p_event_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    public.is_event_host(p_event_id)
    or exists(
      select 1
      from public.guest_links gl
      join public.participants p on p.id = gl.participant_id
      where gl.user_id = auth.uid()
        and gl.event_id = p_event_id
        and p.role in ('admin', 'host')
    );
$$;

create or replace function public.can_organize_event(p_event_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    public.is_event_host(p_event_id)
    or exists(
      select 1
      from public.guest_links gl
      join public.participants p on p.id = gl.participant_id
      where gl.user_id = auth.uid()
        and gl.event_id = p_event_id
        and p.role in ('admin', 'host', 'organizer')
    );
$$;

create or replace function public.is_tenant_member(p_tenant_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.tenant_members tm
    where tm.tenant_id = p_tenant_id and tm.user_id = auth.uid()
  );
$$;

create or replace function public.is_conversation_member(p_conversation_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists(
    select 1
    from public.conversation_members m
    join public.guest_links gl on gl.participant_id = m.participant_id
    where m.conversation_id = p_conversation_id and gl.user_id = auth.uid()
  );
$$;

-- The caller's participant inside one specific event (null when they are not in it).
create or replace function public.my_participant_id(p_event_id uuid)
returns uuid
language sql stable security definer set search_path = public
as $$
  select gl.participant_id
  from public.guest_links gl
  where gl.user_id = auth.uid() and gl.event_id = p_event_id;
$$;

create or replace function public._clean(p_value text, p_max int default 500)
returns text
language sql immutable
as $$
  select left(coalesce(btrim(p_value), ''), p_max);
$$;

create or replace function public._notify_event(
  p_event_id uuid,
  p_kind text,
  p_title text,
  p_body text,
  p_ref uuid,
  p_except uuid default null
)
returns void
language sql security definer set search_path = public
as $$
  insert into public.notifications (event_id, participant_id, kind, title, body, ref_id)
  select p_event_id, p.id, p_kind, p_title, coalesce(p_body, ''), p_ref
  from public.participants p
  where p.event_id = p_event_id
    and (p_except is null or p.id <> p_except);
$$;

create or replace function public._notify_booked(
  p_activity_id uuid,
  p_kind text,
  p_title text,
  p_body text
)
returns void
language sql security definer set search_path = public
as $$
  insert into public.notifications (event_id, participant_id, kind, title, body, ref_id)
  select a.event_id, b.participant_id, p_kind, p_title, coalesce(p_body, ''), a.id
  from public.bookings b
  join public.activities a on a.id = b.activity_id
  where b.activity_id = p_activity_id;
$$;

-- Password guessing protection: 8 wrong tries per event/person in 10 minutes locks it briefly.
create or replace function public._auth_locked(p_scope text, p_target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select count(*) >= 8
  from public.auth_attempts a
  where a.scope = p_scope
    and a.target = p_target
    and a.created_at > now() - interval '10 minutes';
$$;

create or replace function public._auth_failed(p_scope text, p_target uuid)
returns void
language sql security definer set search_path = public
as $$
  delete from public.auth_attempts where created_at < now() - interval '1 day';
  insert into public.auth_attempts (scope, target) values (p_scope, p_target);
$$;

create or replace function public._hash_password(p_password text)
returns text
language sql security definer set search_path = public, extensions
as $$
  select case
    when p_password is null or length(btrim(p_password)) = 0 then null
    else extensions.crypt(p_password, extensions.gen_salt('bf'))
  end;
$$;

create or replace function public._password_ok(p_hash text, p_password text)
returns boolean
language sql stable security definer set search_path = public, extensions
as $$
  select p_hash is null or p_hash = extensions.crypt(coalesce(p_password, ''), p_hash);
$$;

-- ---------------------------------------------------------------------------
-- 3. Plans and workspaces
-- ---------------------------------------------------------------------------

create or replace function public.make_tenant_slug(p_name text)
returns text
language plpgsql
set search_path = public
as $$
declare
  base text;
  candidate text;
  n int := 0;
begin
  base := lower(regexp_replace(lower(coalesce(nullif(btrim(p_name), ''), 'workspace')), '[^a-z0-9]+', '-', 'g'));
  base := btrim(base, '-');
  if length(base) < 2 then base := 'workspace'; end if;
  candidate := left(base, 40);
  while exists(select 1 from public.tenants t where t.slug = candidate) loop
    n := n + 1;
    candidate := left(base, 36) || '-' || n::text;
  end loop;
  return candidate;
end;
$$;

create or replace function public._ensure_tenant(p_user_id uuid)
returns public.tenants
language plpgsql security definer set search_path = public
as $$
declare
  v_profile public.profiles;
  v_tenant public.tenants;
begin
  select * into v_profile from public.profiles where id = p_user_id;
  if v_profile.id is null then
    raise exception 'Profile missing';
  end if;

  -- Only trust a workspace the user really belongs to
  if v_profile.tenant_id is not null then
    select t.* into v_tenant
    from public.tenants t
    where t.id = v_profile.tenant_id
      and (
        t.owner_user_id = p_user_id
        or exists(
          select 1 from public.tenant_members tm
          where tm.tenant_id = t.id and tm.user_id = p_user_id
        )
      );
    if v_tenant.id is not null then
      return v_tenant;
    end if;
  end if;

  select t.* into v_tenant
  from public.tenants t
  where t.owner_user_id = p_user_id
  order by t.created_at
  limit 1;

  if v_tenant.id is null then
    insert into public.tenants (name, slug, owner_user_id, plan)
    values (
      coalesce(nullif(btrim(v_profile.name), ''), 'My') || '''s workspace',
      public.make_tenant_slug(v_profile.name),
      p_user_id,
      'free'
    )
    returning * into v_tenant;
  end if;

  insert into public.tenant_members (tenant_id, user_id, role)
  values (v_tenant.id, p_user_id, 'owner')
  on conflict do nothing;

  update public.profiles
  set tenant_id = v_tenant.id
  where id = p_user_id and tenant_id is distinct from v_tenant.id;

  return v_tenant;
end;
$$;

create or replace function public.ensure_tenant_for_user(p_user_id uuid)
returns public.tenants
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Not allowed';
  end if;
  if exists(select 1 from auth.users u where u.id = p_user_id and u.is_anonymous) then
    raise exception 'Guests do not have a workspace';
  end if;
  return public._ensure_tenant(p_user_id);
end;
$$;

create or replace function public._event_limits(p_event_id uuid)
returns public.plan_limits
language sql stable security definer set search_path = public
as $$
  select pl.*
  from public.plan_limits pl
  where pl.plan = coalesce(
    (
      select t.plan
      from public.events e
      join public.tenants t on t.id = e.tenant_id
      where e.id = p_event_id
    ),
    'free'
  );
$$;

-- Plan, limits and current usage for the signed-in host (shown in account settings).
create or replace function public.my_plan_usage()
returns table (
  plan text,
  max_events int,
  max_people_per_event int,
  max_storage_mb int,
  max_file_mb int,
  events_used int
)
language plpgsql stable security definer set search_path = public
as $$
declare
  v_plan text;
begin
  if auth.uid() is null then
    raise exception 'Sign in required';
  end if;

  select t.plan into v_plan
  from public.profiles p
  join public.tenants t on t.id = p.tenant_id
  where p.id = auth.uid();
  v_plan := coalesce(v_plan, 'free');

  return query
  select
    pl.plan,
    pl.max_events,
    pl.max_people_per_event,
    pl.max_storage_mb,
    pl.max_file_mb,
    (select count(*)::int from public.events e where e.host_id = auth.uid())
  from public.plan_limits pl
  where pl.plan = v_plan;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data->>'name'), ''),
    split_part(coalesce(new.email, 'Guest'), '@', 1)
  );

  insert into public.profiles (id, email, name)
  values (
    new.id,
    coalesce(new.email, new.id::text || '@guest.local'),
    left(v_name, 120)
  )
  on conflict (id) do update
    set email = excluded.email,
        name = coalesce(nullif(public.profiles.name, ''), excluded.name);

  -- Anonymous guests never get a workspace
  if new.email is not null
     and new.email not like '%@guest.local'
     and not coalesce(new.is_anonymous, false) then
    perform public._ensure_tenant(new.id);
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill workspaces for hosts that signed up before tenants existed
do $$
declare
  r record;
begin
  for r in
    select p.id
    from public.profiles p
    join auth.users u on u.id = p.id
    where not coalesce(u.is_anonymous, false)
      and u.email is not null
      and p.tenant_id is null
  loop
    perform public._ensure_tenant(r.id);
  end loop;

  update public.events e
  set tenant_id = p.tenant_id
  from public.profiles p
  where e.host_id = p.id
    and e.tenant_id is null
    and p.tenant_id is not null;
end $$;

create or replace function public.update_own_profile(p_name text, p_avatar_uri text)
returns public.profiles
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.profiles;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  update public.profiles
  set
    name = coalesce(nullif(public._clean(p_name, 120), ''), name),
    avatar_uri = nullif(public._clean(p_avatar_uri, 500), '')
  where id = auth.uid()
  returning * into v_row;
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Events
-- ---------------------------------------------------------------------------

create or replace function public.make_event_code()
returns text
language plpgsql
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..6 loop
    result := result || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return result;
end;
$$;

create or replace function public.make_chat_id()
returns text
language sql
as $$
  select lpad((100000 + floor(random() * 900000))::int::text, 6, '0');
$$;

create or replace function public._safe_event(p_event public.events)
returns public.events
language plpgsql immutable
as $$
begin
  -- Never hand a password hash back to the app
  if p_event.password_hash is not null then
    p_event.password_hash := 'set';
  end if;
  return p_event;
end;
$$;

create or replace function public._safe_participant(p_participant public.participants)
returns public.participants
language plpgsql immutable
as $$
begin
  if p_participant.password_hash is not null then
    p_participant.password_hash := 'set';
  end if;
  return p_participant;
end;
$$;

create or replace function public.create_event(
  p_name text,
  p_description text,
  p_password text default null,
  p_chat_mode public.chat_mode default 'open',
  p_starts_at timestamptz default now(),
  p_ends_at timestamptz default now() + interval '3 days'
)
returns public.events
language plpgsql security definer set search_path = public
as $$
declare
  v_event public.events;
  v_participant public.participants;
  v_conversation_id uuid;
  v_profile public.profiles;
  v_tenant public.tenants;
  v_limits public.plan_limits;
  v_count int;
  v_code text;
begin
  if auth.uid() is null then
    raise exception 'Sign in required';
  end if;
  if exists(select 1 from auth.users u where u.id = auth.uid() and u.is_anonymous) then
    raise exception 'Create a host account to make events';
  end if;
  if length(public._clean(p_name, 120)) = 0 then
    raise exception 'Give the event a name';
  end if;
  if p_ends_at < p_starts_at then
    raise exception 'The end date must be after the start date';
  end if;

  select * into v_profile from public.profiles where id = auth.uid();
  if v_profile.id is null then
    raise exception 'Profile missing';
  end if;

  v_tenant := public._ensure_tenant(auth.uid());

  select * into v_limits from public.plan_limits where plan = v_tenant.plan;
  select count(*) into v_count from public.events e where e.tenant_id = v_tenant.id or e.host_id = auth.uid();
  if v_limits.max_events is not null and v_count >= v_limits.max_events then
    raise exception 'Your plan includes % events. Delete an old event or upgrade to add more.', v_limits.max_events;
  end if;

  loop
    v_code := public.make_event_code();
    exit when not exists(select 1 from public.events where code = v_code);
  end loop;

  insert into public.events (
    code, name, description, host_id, tenant_id, password_hash, chat_mode, starts_at, ends_at
  ) values (
    v_code,
    public._clean(p_name, 120),
    public._clean(p_description, 4000),
    auth.uid(),
    v_tenant.id,
    public._hash_password(p_password),
    p_chat_mode,
    p_starts_at,
    p_ends_at
  ) returning * into v_event;

  insert into public.participants (event_id, display_name, password_hash, chat_id, role, avatar_uri)
  values (v_event.id, v_profile.name, null, public.make_chat_id(), 'admin', null)
  returning * into v_participant;

  insert into public.conversations (event_id, is_group, is_main)
  values (v_event.id, true, true)
  returning id into v_conversation_id;

  insert into public.conversation_members (conversation_id, participant_id)
  values (v_conversation_id, v_participant.id);

  return public._safe_event(v_event);
end;
$$;

create or replace function public.update_event_settings(
  p_event_id uuid,
  p_name text,
  p_description text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_chat_mode public.chat_mode,
  p_password text default null,
  p_clear_password boolean default false
)
returns public.events
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.events;
begin
  if not public.can_manage_event(p_event_id) then
    raise exception 'Not allowed';
  end if;
  if length(public._clean(p_name, 120)) = 0 then
    raise exception 'Give the event a name';
  end if;
  if p_ends_at < p_starts_at then
    raise exception 'The end date must be after the start date';
  end if;

  update public.events
  set
    name = public._clean(p_name, 120),
    description = public._clean(p_description, 4000),
    starts_at = p_starts_at,
    ends_at = p_ends_at,
    chat_mode = p_chat_mode,
    password_hash = case
      when p_clear_password then null
      when p_password is null or length(btrim(p_password)) = 0 then password_hash
      else public._hash_password(p_password)
    end
  where id = p_event_id
  returning * into v_row;

  return public._safe_event(v_row);
end;
$$;

-- Venue, map, contact person and cover image. Only the keys present in p_patch are changed.
create or replace function public.update_event_details(p_event_id uuid, p_patch jsonb)
returns public.events
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.events;
  v_cover text;
begin
  if not public.can_manage_event(p_event_id) then
    raise exception 'Not allowed';
  end if;

  if p_patch ? 'cover_path' then
    v_cover := public._clean(p_patch->>'cover_path', 500);
    if v_cover <> '' and v_cover not like p_event_id::text || '/cover/%' then
      raise exception 'Invalid cover image';
    end if;
  end if;

  update public.events
  set
    venue_name = case when p_patch ? 'venue_name' then public._clean(p_patch->>'venue_name', 200) else venue_name end,
    address = case when p_patch ? 'address' then public._clean(p_patch->>'address', 500) else address end,
    map_url = case when p_patch ? 'map_url' then public._clean(p_patch->>'map_url', 1000) else map_url end,
    info_body = case when p_patch ? 'info_body' then left(coalesce(p_patch->>'info_body', ''), 8000) else info_body end,
    contact_name = case when p_patch ? 'contact_name' then public._clean(p_patch->>'contact_name', 200) else contact_name end,
    contact_phone = case when p_patch ? 'contact_phone' then public._clean(p_patch->>'contact_phone', 60) else contact_phone end,
    cover_path = case when p_patch ? 'cover_path' then v_cover else cover_path end
  where id = p_event_id
  returning * into v_row;

  return public._safe_event(v_row);
end;
$$;

create or replace function public.update_event_info(
  p_event_id uuid,
  p_address text,
  p_map_url text,
  p_info_body text
)
returns public.events
language sql security definer set search_path = public
as $$
  select public.update_event_details(
    p_event_id,
    jsonb_build_object('address', p_address, 'map_url', p_map_url, 'info_body', p_info_body)
  );
$$;

create or replace function public.set_chat_mode(p_event_id uuid, p_chat_mode public.chat_mode)
returns public.events
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.events;
begin
  if not public.can_manage_event(p_event_id) then
    raise exception 'Not allowed';
  end if;
  update public.events set chat_mode = p_chat_mode where id = p_event_id returning * into v_row;
  return public._safe_event(v_row);
end;
$$;

-- Only the account that owns the event can delete it. Returns the stored file paths
-- so the app can remove them from storage.
create or replace function public.delete_event(p_event_id uuid)
returns text[]
language plpgsql security definer set search_path = public
as $$
declare
  v_paths text[];
begin
  if not public.is_event_host(p_event_id) then
    raise exception 'Only the owner can delete this event';
  end if;

  select coalesce(array_agg(x.path), '{}') into v_paths
  from (
    select a.path from public.attachments a where a.event_id = p_event_id
    union
    select e.cover_path from public.events e where e.id = p_event_id and e.cover_path <> ''
    union
    select p.avatar_uri from public.participants p
    where p.event_id = p_event_id and p.avatar_uri like p_event_id::text || '/avatars/%'
  ) x;

  delete from public.events where id = p_event_id;
  return v_paths;
end;
$$;

-- People count per hosted event, so the host's event list does not load every roster.
create or replace function public.my_event_counts()
returns table (event_id uuid, people_count int)
language sql stable security definer set search_path = public
as $$
  select e.id, (select count(*)::int from public.participants p where p.event_id = e.id)
  from public.events e
  where e.host_id = auth.uid();
$$;

create or replace function public.find_event_by_code(p_code text)
returns table (
  id uuid,
  code text,
  name text,
  description text,
  requires_password boolean,
  chat_mode public.chat_mode,
  starts_at timestamptz,
  ends_at timestamptz
)
language sql stable security definer set search_path = public
as $$
  select
    e.id, e.code, e.name, e.description,
    e.password_hash is not null as requires_password,
    e.chat_mode, e.starts_at, e.ends_at
  from public.events e
  where upper(e.code) = upper(btrim(p_code))
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- 5. Joining
-- ---------------------------------------------------------------------------

-- Names a guest can pick from. A wrong event password returns no rows (and is counted).
-- The owner is not listed: owners sign in with their account.
create or replace function public.list_event_participants(
  p_code text,
  p_event_password text default null
)
returns table (
  id uuid,
  display_name text,
  requires_password boolean,
  role public.participant_role,
  chat_id text,
  avatar_uri text
)
language plpgsql security definer set search_path = public
as $$
declare
  v_event public.events;
begin
  select * into v_event from public.events e where upper(e.code) = upper(btrim(p_code));
  if v_event.id is null then
    raise exception 'Event not found';
  end if;

  if v_event.password_hash is not null then
    if public._auth_locked('event', v_event.id) then
      raise exception 'Too many attempts. Try again in a few minutes.';
    end if;
    if not public._password_ok(v_event.password_hash, p_event_password) then
      perform public._auth_failed('event', v_event.id);
      return;
    end if;
  end if;

  return query
  select
    p.id,
    p.display_name,
    p.password_hash is not null as requires_password,
    p.role,
    ''::text as chat_id,
    null::text as avatar_uri
  from public.participants p
  where p.event_id = v_event.id
    and p.role <> 'admin'
  order by lower(p.display_name);
end;
$$;

-- Returns one row on success and no rows when a password is wrong (the failure is counted).
create or replace function public.guest_join(
  p_code text,
  p_event_password text default null,
  p_participant_id uuid default null,
  p_participant_password text default null
)
returns table (
  event_id uuid,
  participant_id uuid,
  host_account_id uuid
)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  v_event public.events;
  v_participant public.participants;
begin
  if auth.uid() is null then
    raise exception 'Auth session required';
  end if;

  select * into v_event from public.events e where upper(e.code) = upper(btrim(p_code));
  if v_event.id is null then
    raise exception 'Event not found';
  end if;

  if public._auth_locked('event', v_event.id) then
    raise exception 'Too many attempts. Try again in a few minutes.';
  end if;
  if not public._password_ok(v_event.password_hash, p_event_password) then
    perform public._auth_failed('event', v_event.id);
    return;
  end if;

  select * into v_participant
  from public.participants p
  where p.id = p_participant_id and p.event_id = v_event.id;
  if v_participant.id is null then
    raise exception 'Participant not found';
  end if;

  -- The owner seat can only be used by the owner account (via host_enter_event)
  if v_participant.role = 'admin' then
    raise exception 'The owner signs in with their account';
  end if;
  -- Hosts and helpers can see private details, so their seat must be password protected
  if v_participant.role in ('host', 'organizer') and v_participant.password_hash is null then
    raise exception 'This person needs a password first. Ask the host to set one.';
  end if;

  if public._auth_locked('participant', v_participant.id) then
    raise exception 'Too many attempts. Try again in a few minutes.';
  end if;
  if not public._password_ok(v_participant.password_hash, p_participant_password) then
    perform public._auth_failed('participant', v_participant.id);
    return;
  end if;

  delete from public.auth_attempts a where a.scope = 'participant' and a.target = v_participant.id;

  insert into public.guest_links (user_id, participant_id, event_id, last_seen_at)
  values (auth.uid(), v_participant.id, v_event.id, now())
  on conflict (user_id) do update
    set participant_id = excluded.participant_id,
        event_id = excluded.event_id,
        last_seen_at = now();

  return query select v_event.id, v_participant.id, null::uuid;
end;
$$;

create or replace function public.host_enter_event(p_event_id uuid)
returns table (
  event_id uuid,
  participant_id uuid,
  host_account_id uuid
)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
declare
  v_event public.events;
  v_participant public.participants;
  v_profile public.profiles;
  v_main uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in required';
  end if;

  select * into v_event from public.events e where e.id = p_event_id and e.host_id = auth.uid();
  if v_event.id is null then
    raise exception 'Event not found';
  end if;

  select * into v_profile from public.profiles where id = auth.uid();

  select * into v_participant
  from public.participants p
  where p.event_id = p_event_id and p.role = 'admin'
  order by p.created_at
  limit 1;

  if v_participant.id is null then
    insert into public.participants (event_id, display_name, chat_id, role)
    values (p_event_id, v_profile.name, public.make_chat_id(), 'admin')
    returning * into v_participant;

    select c.id into v_main from public.conversations c where c.event_id = p_event_id and c.is_main;
    if v_main is not null then
      insert into public.conversation_members (conversation_id, participant_id)
      values (v_main, v_participant.id)
      on conflict do nothing;
    end if;
  end if;

  insert into public.guest_links (user_id, participant_id, event_id, last_seen_at)
  values (auth.uid(), v_participant.id, v_event.id, now())
  on conflict (user_id) do update
    set participant_id = excluded.participant_id,
        event_id = excluded.event_id,
        last_seen_at = now();

  return query select v_event.id, v_participant.id, v_event.host_id;
end;
$$;

-- Called quietly by the app so hosts can see who has been active recently.
create or replace function public.touch_presence()
returns void
language sql security definer set search_path = public
as $$
  update public.guest_links
  set last_seen_at = now()
  where user_id = auth.uid()
    and last_seen_at < now() - interval '1 minute';
$$;

-- ---------------------------------------------------------------------------
-- 6. People
-- ---------------------------------------------------------------------------

drop function if exists public.add_participant(uuid, text, text, public.participant_role);
drop function if exists public.add_participant(uuid, text, text, public.participant_role, text);

create function public.add_participant(
  p_event_id uuid,
  p_display_name text,
  p_password text default null,
  p_role public.participant_role default 'member',
  p_group text default null
)
returns public.participants
language plpgsql security definer set search_path = public
as $$
declare
  v_participant public.participants;
  v_main uuid;
  v_name text := public._clean(p_display_name, 80);
  v_limits public.plan_limits;
  v_count int;
begin
  if not public.can_manage_event(p_event_id) then
    raise exception 'Not allowed';
  end if;
  if length(v_name) = 0 then
    raise exception 'Enter a name';
  end if;
  if exists(
    select 1 from public.participants p
    where p.event_id = p_event_id and lower(p.display_name) = lower(v_name)
  ) then
    raise exception 'A participant with that name already exists';
  end if;
  if p_role = 'admin' then
    raise exception 'Only the event creator is the owner';
  end if;
  if p_role in ('host', 'organizer') and (p_password is null or length(btrim(p_password)) = 0) then
    raise exception 'Hosts and helpers need a password';
  end if;
  if p_role = 'host' and not (
    public.is_event_host(p_event_id)
    or exists(
      select 1 from public.participants me
      where me.id = public.my_participant_id(p_event_id) and me.role = 'admin'
    )
  ) then
    raise exception 'Only the owner can add hosts';
  end if;

  v_limits := public._event_limits(p_event_id);
  select count(*) into v_count from public.participants p where p.event_id = p_event_id;
  if v_limits.max_people_per_event is not null and v_count >= v_limits.max_people_per_event then
    raise exception 'This plan includes % people per event. Upgrade to add more.', v_limits.max_people_per_event;
  end if;

  insert into public.participants (event_id, display_name, password_hash, chat_id, role, group_name)
  values (
    p_event_id, v_name, public._hash_password(p_password), public.make_chat_id(), p_role,
    public._clean(p_group, 80)
  )
  returning * into v_participant;

  select c.id into v_main from public.conversations c where c.event_id = p_event_id and c.is_main;
  if v_main is not null then
    insert into public.conversation_members (conversation_id, participant_id)
    values (v_main, v_participant.id)
    on conflict do nothing;
  end if;

  return public._safe_participant(v_participant);
end;
$$;

-- Paste a list of names. Existing names are skipped. Returns how many were added.
create or replace function public.bulk_add_participants(
  p_event_id uuid,
  p_names text[],
  p_group text default null
)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  v_name text;
  v_added int := 0;
  v_count int;
  v_limits public.plan_limits;
  v_main uuid;
  v_id uuid;
begin
  if not public.can_manage_event(p_event_id) then
    raise exception 'Not allowed';
  end if;

  v_limits := public._event_limits(p_event_id);
  select count(*) into v_count from public.participants p where p.event_id = p_event_id;
  select c.id into v_main from public.conversations c where c.event_id = p_event_id and c.is_main;

  foreach v_name in array coalesce(p_names, '{}') loop
    v_name := public._clean(v_name, 80);
    continue when length(v_name) = 0;
    continue when exists(
      select 1 from public.participants p
      where p.event_id = p_event_id and lower(p.display_name) = lower(v_name)
    );
    if v_limits.max_people_per_event is not null and v_count >= v_limits.max_people_per_event then
      if v_added = 0 then
        raise exception 'This plan includes % people per event. Upgrade to add more.', v_limits.max_people_per_event;
      end if;
      exit;
    end if;

    insert into public.participants (event_id, display_name, chat_id, role, group_name)
    values (p_event_id, v_name, public.make_chat_id(), 'member', public._clean(p_group, 80))
    returning id into v_id;

    if v_main is not null then
      insert into public.conversation_members (conversation_id, participant_id)
      values (v_main, v_id)
      on conflict do nothing;
    end if;

    v_added := v_added + 1;
    v_count := v_count + 1;
  end loop;

  return v_added;
end;
$$;

create or replace function public.update_participant_role(
  p_participant_id uuid,
  p_role public.participant_role
)
returns public.participants
language plpgsql security definer set search_path = public
as $$
declare
  v_participant public.participants;
  v_is_owner boolean;
begin
  select * into v_participant from public.participants where id = p_participant_id;
  if v_participant.id is null then
    raise exception 'Participant not found';
  end if;
  if not public.can_manage_event(v_participant.event_id) then
    raise exception 'Not allowed';
  end if;
  if v_participant.role = 'admin' then
    raise exception 'The owner role cannot be changed';
  end if;
  if p_role = 'admin' then
    raise exception 'There is only one owner';
  end if;

  v_is_owner := public.is_event_host(v_participant.event_id)
    or exists(
      select 1 from public.participants me
      where me.id = public.my_participant_id(v_participant.event_id) and me.role = 'admin'
    );

  if (p_role = 'host' or v_participant.role = 'host') and not v_is_owner then
    raise exception 'Only the owner can change hosts';
  end if;
  if p_role in ('host', 'organizer') and v_participant.password_hash is null then
    raise exception 'Set a password for this person first';
  end if;

  update public.participants set role = p_role where id = p_participant_id
  returning * into v_participant;

  return public._safe_participant(v_participant);
end;
$$;

-- Edit a person. Guests can edit their own personal details; hosts can edit everything.
-- Only the keys present in p_patch are changed.
create or replace function public.update_participant_profile(p_participant_id uuid, p_patch jsonb)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.participants;
  v_self boolean;
  v_manage boolean;
  v_name text;
  v_avatar text;
begin
  select * into v_row from public.participants where id = p_participant_id;
  if v_row.id is null then
    raise exception 'Person not found';
  end if;

  v_self := public.my_participant_id(v_row.event_id) = v_row.id;
  v_manage := public.can_manage_event(v_row.event_id);
  if not (coalesce(v_self, false) or v_manage) then
    raise exception 'Not allowed';
  end if;

  if not v_manage and p_patch ?| array[
    'display_name', 'group_name', 'stay_place', 'stay_area', 'stay_room', 'stay_notes', 'host_notes'
  ] then
    raise exception 'Only hosts can change that';
  end if;

  if p_patch ? 'display_name' then
    v_name := public._clean(p_patch->>'display_name', 80);
    if length(v_name) = 0 then
      raise exception 'Enter a name';
    end if;
    if exists(
      select 1 from public.participants p
      where p.event_id = v_row.event_id and p.id <> v_row.id and lower(p.display_name) = lower(v_name)
    ) then
      raise exception 'A participant with that name already exists';
    end if;
  end if;

  if p_patch ? 'avatar_uri' then
    v_avatar := public._clean(p_patch->>'avatar_uri', 500);
    if v_avatar <> '' and v_avatar not like v_row.event_id::text || '/avatars/' || v_row.id::text || '/%' then
      raise exception 'Invalid photo';
    end if;
  end if;

  update public.participants
  set
    display_name = case when p_patch ? 'display_name' then v_name else display_name end,
    avatar_uri = case when p_patch ? 'avatar_uri' then nullif(v_avatar, '') else avatar_uri end,
    group_name = case when p_patch ? 'group_name' then public._clean(p_patch->>'group_name', 80) else group_name end,
    about = case when p_patch ? 'about' then public._clean(p_patch->>'about', 500) else about end,
    phone = case when p_patch ? 'phone' then public._clean(p_patch->>'phone', 40) else phone end,
    email = case when p_patch ? 'email' then public._clean(p_patch->>'email', 200) else email end,
    share_contact = case when p_patch ? 'share_contact' then coalesce((p_patch->>'share_contact')::boolean, false) else share_contact end,
    dietary = case when p_patch ? 'dietary' then public._clean(p_patch->>'dietary', 500) else dietary end,
    medical_notes = case when p_patch ? 'medical_notes' then public._clean(p_patch->>'medical_notes', 1000) else medical_notes end,
    emergency_name = case when p_patch ? 'emergency_name' then public._clean(p_patch->>'emergency_name', 120) else emergency_name end,
    emergency_phone = case when p_patch ? 'emergency_phone' then public._clean(p_patch->>'emergency_phone', 40) else emergency_phone end,
    arrival_at = case when p_patch ? 'arrival_at' then nullif(p_patch->>'arrival_at', '')::timestamptz else arrival_at end,
    departure_at = case when p_patch ? 'departure_at' then nullif(p_patch->>'departure_at', '')::timestamptz else departure_at end,
    stay_place = case when p_patch ? 'stay_place' then public._clean(p_patch->>'stay_place', 120) else stay_place end,
    stay_area = case when p_patch ? 'stay_area' then public._clean(p_patch->>'stay_area', 120) else stay_area end,
    stay_room = case when p_patch ? 'stay_room' then public._clean(p_patch->>'stay_room', 60) else stay_room end,
    stay_notes = case when p_patch ? 'stay_notes' then public._clean(p_patch->>'stay_notes', 500) else stay_notes end,
    host_notes = case when p_patch ? 'host_notes' then public._clean(p_patch->>'host_notes', 1000) else host_notes end
  where id = p_participant_id;

  return true;
end;
$$;

create or replace function public.update_participant_stay(
  p_participant_id uuid,
  p_stay_place text,
  p_stay_area text,
  p_stay_room text,
  p_stay_notes text
)
returns public.participants
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.participants;
begin
  perform public.update_participant_profile(
    p_participant_id,
    jsonb_build_object(
      'stay_place', p_stay_place, 'stay_area', p_stay_area,
      'stay_room', p_stay_room, 'stay_notes', p_stay_notes
    )
  );
  select * into v_row from public.participants where id = p_participant_id;
  return public._safe_participant(v_row);
end;
$$;

-- Set or change a person's join password. People can protect their own seat;
-- hosts can reset anyone's. An empty password removes it (not allowed for hosts/helpers).
create or replace function public.set_participant_password(p_participant_id uuid, p_password text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.participants;
  v_self boolean;
  v_empty boolean := p_password is null or length(btrim(p_password)) = 0;
begin
  select * into v_row from public.participants where id = p_participant_id;
  if v_row.id is null then
    raise exception 'Person not found';
  end if;
  v_self := coalesce(public.my_participant_id(v_row.event_id) = v_row.id, false);
  if not (v_self or public.can_manage_event(v_row.event_id)) then
    raise exception 'Not allowed';
  end if;
  if v_row.role = 'admin' then
    raise exception 'The owner signs in with their account';
  end if;
  if v_empty and v_row.role in ('host', 'organizer') then
    raise exception 'Hosts and helpers need a password';
  end if;
  if not v_empty and length(p_password) < 4 then
    raise exception 'Use at least 4 characters';
  end if;

  update public.participants
  set password_hash = public._hash_password(p_password)
  where id = p_participant_id;

  delete from public.auth_attempts a where a.scope = 'participant' and a.target = p_participant_id;
  return true;
end;
$$;

create or replace function public.set_checked_in(p_participant_id uuid, p_checked_in boolean)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_event_id uuid;
begin
  select event_id into v_event_id from public.participants where id = p_participant_id;
  if v_event_id is null then
    raise exception 'Person not found';
  end if;
  if not public.can_organize_event(v_event_id) then
    raise exception 'Not allowed';
  end if;
  update public.participants
  set checked_in_at = case
    when not coalesce(p_checked_in, false) then null
    else coalesce(checked_in_at, now())
  end
  where id = p_participant_id;
  return true;
end;
$$;

create or replace function public.remove_participant(p_participant_id uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_participant public.participants;
  v_activity uuid;
begin
  select * into v_participant from public.participants where id = p_participant_id;
  if v_participant.id is null then
    raise exception 'Participant not found';
  end if;
  if not public.can_manage_event(v_participant.event_id) then
    raise exception 'Not allowed';
  end if;
  if v_participant.role = 'admin' then
    raise exception 'You cannot remove the owner';
  end if;
  if v_participant.role = 'host' and not (
    public.is_event_host(v_participant.event_id)
    or exists(
      select 1 from public.participants me
      where me.id = public.my_participant_id(v_participant.event_id) and me.role = 'admin'
    )
  ) then
    raise exception 'Only the owner can remove hosts';
  end if;

  delete from public.guest_links where participant_id = p_participant_id;
  delete from public.chat_invites
  where from_participant_id = p_participant_id or to_participant_id = p_participant_id;
  delete from public.messages where sender_participant_id = p_participant_id;
  delete from public.conversation_members where participant_id = p_participant_id;
  delete from public.conversations c
  where c.is_group = false
    and c.event_id = v_participant.event_id
    and not exists (select 1 from public.conversation_members m where m.conversation_id = c.id);

  -- Free their spots for people on the waitlist
  for v_activity in
    delete from public.bookings where participant_id = p_participant_id returning activity_id
  loop
    perform public._promote_waitlist(v_activity);
  end loop;

  delete from public.participants where id = p_participant_id;
  return true;
end;
$$;

-- The roster. Everyone sees names, roles, groups and bios. Private details (room, phone,
-- dietary, medical, emergency contact, check-in) are only returned to hosts/helpers and to
-- the person themselves. Phone/email are shown to other guests only if the person opted in.
drop function if exists public.list_event_people(uuid);

create function public.list_event_people(p_event_id uuid)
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
  stay_notes text,
  group_name text,
  about text,
  phone text,
  email text,
  share_contact boolean,
  dietary text,
  medical_notes text,
  emergency_name text,
  emergency_phone text,
  arrival_at timestamptz,
  departure_at timestamptz,
  host_notes text,
  checked_in_at timestamptz,
  joined boolean,
  last_seen_at timestamptz,
  is_private_visible boolean
)
language plpgsql stable security definer set search_path = public
as $$
declare
  v_me uuid := public.my_participant_id(p_event_id);
  v_staff boolean := public.can_organize_event(p_event_id);
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if not public.is_event_member(p_event_id) then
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
    (p.password_hash is not null),
    case when v_staff or p.id = v_me then p.stay_place else '' end,
    case when v_staff or p.id = v_me then p.stay_area else '' end,
    case when v_staff or p.id = v_me then p.stay_room else '' end,
    case when v_staff or p.id = v_me then p.stay_notes else '' end,
    p.group_name,
    p.about,
    case when v_staff or p.id = v_me or p.share_contact then p.phone else '' end,
    case when v_staff or p.id = v_me or p.share_contact then p.email else '' end,
    p.share_contact,
    case when v_staff or p.id = v_me then p.dietary else '' end,
    case when v_staff or p.id = v_me then p.medical_notes else '' end,
    case when v_staff or p.id = v_me then p.emergency_name else '' end,
    case when v_staff or p.id = v_me then p.emergency_phone else '' end,
    case when v_staff or p.id = v_me then p.arrival_at end,
    case when v_staff or p.id = v_me then p.departure_at end,
    case when v_staff then p.host_notes else '' end,
    case when v_staff or p.id = v_me then p.checked_in_at end,
    case when v_staff or p.id = v_me then seen.last_seen_at is not null else false end,
    case when v_staff then seen.last_seen_at end,
    (v_staff or p.id = v_me)
  from public.participants p
  left join lateral (
    select max(gl.last_seen_at) as last_seen_at
    from public.guest_links gl
    where gl.participant_id = p.id
  ) seen on true
  where p.event_id = p_event_id
  order by lower(p.display_name);
end;
$$;

create or replace function public.list_event_presence(p_event_id uuid)
returns table (participant_id uuid)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.can_organize_event(p_event_id) then
    raise exception 'Not allowed';
  end if;
  return query
  select distinct gl.participant_id
  from public.guest_links gl
  where gl.event_id = p_event_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Activities and bookings (with waitlist)
-- ---------------------------------------------------------------------------

create or replace function public._promote_waitlist(p_activity_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_activity public.activities;
  v_confirmed int;
  v_next public.bookings;
begin
  select * into v_activity from public.activities where id = p_activity_id for update;
  if v_activity.id is null or v_activity.cancelled_at is not null then
    return;
  end if;

  loop
    select count(*) into v_confirmed
    from public.bookings b
    where b.activity_id = p_activity_id and b.status = 'confirmed';
    exit when v_activity.capacity is not null and v_confirmed >= v_activity.capacity;

    select * into v_next
    from public.bookings b
    where b.activity_id = p_activity_id and b.status = 'waitlist'
    order by b.created_at, b.id
    limit 1;
    exit when v_next.id is null;

    update public.bookings set status = 'confirmed' where id = v_next.id;
    insert into public.notifications (event_id, participant_id, kind, title, body, ref_id)
    values (v_activity.event_id, v_next.participant_id, 'booking', 'You got a spot', v_activity.title, v_activity.id);
  end loop;
end;
$$;

-- Create (p_activity_id null) or edit an activity. p_data keys: title, description, location,
-- starts_at, ends_at, capacity, category, meeting_point, bring, leader, requires_booking, notify.
create or replace function public.save_activity(p_event_id uuid, p_activity_id uuid, p_data jsonb)
returns public.activities
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.activities;
  v_old public.activities;
  v_title text := public._clean(p_data->>'title', 160);
  v_starts timestamptz := nullif(p_data->>'starts_at', '')::timestamptz;
  v_ends timestamptz := nullif(p_data->>'ends_at', '')::timestamptz;
  v_capacity int := nullif(p_data->>'capacity', '')::int;
  v_booking boolean := coalesce((p_data->>'requires_booking')::boolean, true);
  v_notify boolean := coalesce((p_data->>'notify')::boolean, true);
  v_category text := coalesce(nullif(public._clean(p_data->>'category', 40), ''), 'general');
begin
  if not public.can_organize_event(p_event_id) then
    raise exception 'Not allowed';
  end if;
  if length(v_title) = 0 then
    raise exception 'Add a title';
  end if;
  if v_starts is null or v_ends is null then
    raise exception 'Add a start and end time';
  end if;
  if v_ends <= v_starts then
    raise exception 'The end time must be after the start';
  end if;
  if v_capacity is not null and v_capacity < 1 then
    v_capacity := null;
  end if;
  if not v_booking then
    v_capacity := null;
  end if;

  if p_activity_id is null then
    insert into public.activities (
      event_id, title, description, location, starts_at, ends_at, capacity,
      category, meeting_point, bring, leader, requires_booking
    ) values (
      p_event_id, v_title,
      public._clean(p_data->>'description', 4000),
      public._clean(p_data->>'location', 200),
      v_starts, v_ends, v_capacity, v_category,
      public._clean(p_data->>'meeting_point', 200),
      public._clean(p_data->>'bring', 500),
      public._clean(p_data->>'leader', 120),
      v_booking
    ) returning * into v_row;

    if v_notify then
      perform public._notify_event(
        p_event_id, 'activity', 'New activity', v_title, v_row.id, public.my_participant_id(p_event_id)
      );
    end if;
    return v_row;
  end if;

  select * into v_old from public.activities where id = p_activity_id and event_id = p_event_id for update;
  if v_old.id is null then
    raise exception 'Activity not found';
  end if;

  update public.activities
  set
    title = v_title,
    description = public._clean(p_data->>'description', 4000),
    location = public._clean(p_data->>'location', 200),
    starts_at = v_starts,
    ends_at = v_ends,
    capacity = v_capacity,
    category = v_category,
    meeting_point = public._clean(p_data->>'meeting_point', 200),
    bring = public._clean(p_data->>'bring', 500),
    leader = public._clean(p_data->>'leader', 120),
    requires_booking = v_booking,
    updated_at = now()
  where id = p_activity_id
  returning * into v_row;

  if v_notify and (
    v_old.starts_at <> v_row.starts_at
    or v_old.ends_at <> v_row.ends_at
    or v_old.location <> v_row.location
    or v_old.meeting_point <> v_row.meeting_point
  ) then
    perform public._notify_booked(v_row.id, 'activity_update', 'Activity changed', v_row.title);
  end if;

  perform public._promote_waitlist(v_row.id);
  return v_row;
end;
$$;

create or replace function public.add_activity(
  p_event_id uuid,
  p_title text,
  p_description text,
  p_location text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_capacity int default null
)
returns public.activities
language sql security definer set search_path = public
as $$
  select public.save_activity(
    p_event_id,
    null,
    jsonb_build_object(
      'title', p_title, 'description', p_description, 'location', p_location,
      'starts_at', p_starts_at, 'ends_at', p_ends_at, 'capacity', p_capacity
    )
  );
$$;

-- Cancelling keeps the activity on the calendar, marked as cancelled, and tells booked guests.
create or replace function public.set_activity_cancelled(p_activity_id uuid, p_cancelled boolean)
returns public.activities
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.activities;
begin
  select * into v_row from public.activities where id = p_activity_id;
  if v_row.id is null then
    raise exception 'Activity not found';
  end if;
  if not public.can_organize_event(v_row.event_id) then
    raise exception 'Not allowed';
  end if;

  update public.activities
  set cancelled_at = case when coalesce(p_cancelled, false) then coalesce(cancelled_at, now()) else null end,
      updated_at = now()
  where id = p_activity_id
  returning * into v_row;

  if v_row.cancelled_at is not null then
    perform public._notify_booked(v_row.id, 'activity_cancelled', 'Activity cancelled', v_row.title);
  else
    perform public._notify_booked(v_row.id, 'activity_update', 'Activity is back on', v_row.title);
  end if;
  return v_row;
end;
$$;

create or replace function public.delete_activity(p_activity_id uuid)
returns text[]
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.activities;
  v_paths text[];
begin
  select * into v_row from public.activities where id = p_activity_id;
  if v_row.id is null then
    raise exception 'Activity not found';
  end if;
  if not public.can_organize_event(v_row.event_id) then
    raise exception 'Not allowed';
  end if;

  if v_row.cancelled_at is null and v_row.ends_at > now() then
    perform public._notify_booked(v_row.id, 'activity_cancelled', 'Activity cancelled', v_row.title);
  end if;

  select coalesce(array_agg(a.path), '{}') into v_paths
  from public.attachments a
  where a.owner_type = 'activity' and a.owner_id = p_activity_id;

  delete from public.activities where id = p_activity_id;
  return v_paths;
end;
$$;

create or replace function public.clear_event_activities(p_event_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.can_manage_event(p_event_id) then
    raise exception 'Not allowed';
  end if;
  delete from public.activities where event_id = p_event_id;
end;
$$;

-- Book / cancel. When the activity is full the guest joins the waitlist and is moved up
-- automatically when a spot frees. Returns 'confirmed', 'waitlist' or 'cancelled'.
drop function if exists public.toggle_booking(uuid);

create function public.toggle_booking(p_activity_id uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_activity public.activities;
  v_me uuid;
  v_existing public.bookings;
  v_count int;
begin
  select * into v_activity from public.activities where id = p_activity_id for update;
  if v_activity.id is null then
    raise exception 'Activity not found';
  end if;

  v_me := public.my_participant_id(v_activity.event_id);
  if v_me is null then
    raise exception 'Join the event first';
  end if;

  select * into v_existing
  from public.bookings b
  where b.activity_id = p_activity_id and b.participant_id = v_me;

  if v_existing.id is not null then
    delete from public.bookings where id = v_existing.id;
    if v_existing.status = 'confirmed' then
      perform public._promote_waitlist(p_activity_id);
    end if;
    return 'cancelled';
  end if;

  if v_activity.cancelled_at is not null then
    raise exception 'This activity was cancelled';
  end if;
  if not v_activity.requires_booking then
    raise exception 'No booking needed for this activity';
  end if;

  select count(*) into v_count
  from public.bookings b
  where b.activity_id = p_activity_id and b.status = 'confirmed';

  if v_activity.capacity is not null and v_count >= v_activity.capacity then
    insert into public.bookings (activity_id, participant_id, status)
    values (p_activity_id, v_me, 'waitlist');
    return 'waitlist';
  end if;

  insert into public.bookings (activity_id, participant_id, status)
  values (p_activity_id, v_me, 'confirmed');
  return 'confirmed';
end;
$$;

-- Hosts/helpers can add or remove a person from an activity (e.g. by request at the desk).
create or replace function public.set_booking(
  p_activity_id uuid,
  p_participant_id uuid,
  p_booked boolean
)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_activity public.activities;
  v_existing public.bookings;
begin
  select * into v_activity from public.activities where id = p_activity_id for update;
  if v_activity.id is null then
    raise exception 'Activity not found';
  end if;
  if not public.can_organize_event(v_activity.event_id) then
    raise exception 'Not allowed';
  end if;
  if not exists(
    select 1 from public.participants p
    where p.id = p_participant_id and p.event_id = v_activity.event_id
  ) then
    raise exception 'Person not found';
  end if;

  select * into v_existing
  from public.bookings b
  where b.activity_id = p_activity_id and b.participant_id = p_participant_id;

  if not coalesce(p_booked, false) then
    if v_existing.id is not null then
      delete from public.bookings where id = v_existing.id;
      if v_existing.status = 'confirmed' then
        perform public._promote_waitlist(p_activity_id);
      end if;
    end if;
    return 'cancelled';
  end if;

  if v_existing.id is null then
    insert into public.bookings (activity_id, participant_id, status)
    values (p_activity_id, p_participant_id, 'confirmed');
  elsif v_existing.status <> 'confirmed' then
    update public.bookings set status = 'confirmed' where id = v_existing.id;
  end if;
  return 'confirmed';
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Updates (announcements) and guide cards
-- ---------------------------------------------------------------------------

create or replace function public.save_announcement(
  p_event_id uuid,
  p_announcement_id uuid,
  p_title text,
  p_body text,
  p_pinned boolean default false
)
returns public.announcements
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.announcements;
  v_title text := public._clean(p_title, 160);
  v_body text := left(coalesce(btrim(p_body), ''), 8000);
  v_me uuid := public.my_participant_id(p_event_id);
begin
  if not public.can_organize_event(p_event_id) then
    raise exception 'Not allowed';
  end if;
  if length(v_title) = 0 then
    raise exception 'Add a title';
  end if;

  if p_announcement_id is null then
    insert into public.announcements (
      event_id, title, body, pinned, created_by_host_id, created_by_participant_id
    )
    select p_event_id, v_title, v_body, coalesce(p_pinned, false), coalesce(auth.uid(), e.host_id), v_me
    from public.events e
    where e.id = p_event_id
    returning * into v_row;

    perform public._notify_event(p_event_id, 'news', 'New update', v_title, v_row.id, v_me);
    return v_row;
  end if;

  update public.announcements
  set title = v_title, body = v_body, pinned = coalesce(p_pinned, false), updated_at = now()
  where id = p_announcement_id and event_id = p_event_id
  returning * into v_row;
  if v_row.id is null then
    raise exception 'Update not found';
  end if;
  return v_row;
end;
$$;

create or replace function public.add_announcement(p_event_id uuid, p_title text, p_body text)
returns public.announcements
language sql security definer set search_path = public
as $$
  select public.save_announcement(p_event_id, null, p_title, p_body, false);
$$;

create or replace function public.delete_announcement(p_announcement_id uuid)
returns text[]
language plpgsql security definer set search_path = public
as $$
declare
  v_event_id uuid;
  v_paths text[];
begin
  select event_id into v_event_id from public.announcements where id = p_announcement_id;
  if v_event_id is null then
    raise exception 'Update not found';
  end if;
  if not public.can_organize_event(v_event_id) then
    raise exception 'Not allowed';
  end if;

  select coalesce(array_agg(a.path), '{}') into v_paths
  from public.attachments a
  where a.owner_type = 'announcement' and a.owner_id = p_announcement_id;

  delete from public.notifications where ref_id = p_announcement_id and kind = 'news';
  delete from public.announcements where id = p_announcement_id;
  return v_paths;
end;
$$;

create or replace function public.save_info_card(
  p_event_id uuid,
  p_card_id uuid,
  p_category text,
  p_title text,
  p_body text,
  p_link_url text default '',
  p_pinned boolean default false
)
returns public.info_cards
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.info_cards;
  v_title text := public._clean(p_title, 160);
  v_link text := public._clean(p_link_url, 1000);
begin
  if not public.can_organize_event(p_event_id) then
    raise exception 'Not allowed';
  end if;
  if length(v_title) = 0 then
    raise exception 'Add a title';
  end if;
  if v_link <> '' and v_link !~* '^(https?://|mailto:|tel:)' then
    v_link := 'https://' || v_link;
  end if;

  if p_card_id is null then
    insert into public.info_cards (
      event_id, category, title, body, link_url, pinned, sort_order, created_by_participant_id
    ) values (
      p_event_id,
      coalesce(nullif(public._clean(p_category, 40), ''), 'general'),
      v_title,
      left(coalesce(btrim(p_body), ''), 8000),
      v_link,
      coalesce(p_pinned, false),
      coalesce((select max(c.sort_order) + 1 from public.info_cards c where c.event_id = p_event_id), 0),
      public.my_participant_id(p_event_id)
    ) returning * into v_row;
    return v_row;
  end if;

  update public.info_cards
  set
    category = coalesce(nullif(public._clean(p_category, 40), ''), 'general'),
    title = v_title,
    body = left(coalesce(btrim(p_body), ''), 8000),
    link_url = v_link,
    pinned = coalesce(p_pinned, false),
    updated_at = now()
  where id = p_card_id and event_id = p_event_id
  returning * into v_row;
  if v_row.id is null then
    raise exception 'Card not found';
  end if;
  return v_row;
end;
$$;

create or replace function public.delete_info_card(p_card_id uuid)
returns text[]
language plpgsql security definer set search_path = public
as $$
declare
  v_event_id uuid;
  v_paths text[];
begin
  select event_id into v_event_id from public.info_cards where id = p_card_id;
  if v_event_id is null then
    raise exception 'Card not found';
  end if;
  if not public.can_organize_event(v_event_id) then
    raise exception 'Not allowed';
  end if;

  select coalesce(array_agg(a.path), '{}') into v_paths
  from public.attachments a
  where a.owner_type = 'info_card' and a.owner_id = p_card_id;

  delete from public.info_cards where id = p_card_id;
  return v_paths;
end;
$$;

-- Move a card up (-1) or down (+1) in the guide. Pinned cards always show first,
-- so a card only swaps places with a neighbour that is pinned the same way.
create or replace function public.move_info_card(p_card_id uuid, p_direction int)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_card public.info_cards;
  v_other public.info_cards;
begin
  select * into v_card from public.info_cards where id = p_card_id;
  if v_card.id is null then
    raise exception 'Card not found';
  end if;
  if not public.can_organize_event(v_card.event_id) then
    raise exception 'Not allowed';
  end if;

  if p_direction < 0 then
    select * into v_other
    from public.info_cards c
    where c.event_id = v_card.event_id
      and c.pinned = v_card.pinned
      and (c.sort_order, c.created_at) < (v_card.sort_order, v_card.created_at)
    order by c.sort_order desc, c.created_at desc
    limit 1;
  else
    select * into v_other
    from public.info_cards c
    where c.event_id = v_card.event_id
      and c.pinned = v_card.pinned
      and (c.sort_order, c.created_at) > (v_card.sort_order, v_card.created_at)
    order by c.sort_order, c.created_at
    limit 1;
  end if;

  if v_other.id is null then
    return false;
  end if;

  if v_other.sort_order = v_card.sort_order then
    -- Older data may share the same position; renumber the whole list once
    with ordered as (
      select c.id, row_number() over (order by c.sort_order, c.created_at) as rn
      from public.info_cards c
      where c.event_id = v_card.event_id
    )
    update public.info_cards c set sort_order = o.rn from ordered o where o.id = c.id;
    select * into v_card from public.info_cards where id = v_card.id;
    select * into v_other from public.info_cards where id = v_other.id;
  end if;

  update public.info_cards set sort_order = v_other.sort_order where id = v_card.id;
  update public.info_cards set sort_order = v_card.sort_order where id = v_other.id;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. File attachments
-- ---------------------------------------------------------------------------

create or replace function public._attach(
  p_event_id uuid,
  p_owner_type text,
  p_owner_id uuid,
  p_conversation_id uuid,
  p_path text,
  p_name text,
  p_mime_type text,
  p_size_bytes bigint
)
returns public.attachments
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.attachments;
  v_limits public.plan_limits := public._event_limits(p_event_id);
  v_used bigint;
  v_size bigint;
  v_prefix text;
begin
  v_prefix := p_event_id::text || '/' || case p_owner_type
    when 'info_card' then 'info/'
    when 'announcement' then 'news/'
    when 'activity' then 'activity/'
    when 'message' then 'chat/' || p_conversation_id::text || '/'
  end;
  if p_path is null or position(v_prefix in p_path) <> 1 or p_path like '%..%' then
    raise exception 'Invalid file';
  end if;

  -- Trust the size storage recorded, not the one the app sent
  select coalesce((o.metadata->>'size')::bigint, p_size_bytes, 0) into v_size
  from storage.objects o
  where o.bucket_id = 'event-files' and o.name = p_path;
  if not found then
    raise exception 'Upload the file first';
  end if;

  if v_size > v_limits.max_file_mb::bigint * 1024 * 1024 then
    raise exception 'Files can be up to % MB', v_limits.max_file_mb;
  end if;

  select coalesce(sum(a.size_bytes), 0) into v_used from public.attachments a where a.event_id = p_event_id;
  if v_limits.max_storage_mb is not null
     and v_used + v_size > v_limits.max_storage_mb::bigint * 1024 * 1024 then
    raise exception 'This event has used its % MB of file storage. Remove files or upgrade.', v_limits.max_storage_mb;
  end if;

  insert into public.attachments (
    event_id, owner_type, owner_id, conversation_id, path, name, mime_type, size_bytes,
    created_by_participant_id
  ) values (
    p_event_id, p_owner_type, p_owner_id, p_conversation_id, p_path,
    coalesce(nullif(public._clean(p_name, 200), ''), 'file'),
    coalesce(nullif(public._clean(p_mime_type, 120), ''), 'application/octet-stream'),
    v_size,
    public.my_participant_id(p_event_id)
  ) returning * into v_row;
  return v_row;
end;
$$;

-- Register an uploaded file on a guide card, an update or an activity.
create or replace function public.add_attachment(
  p_owner_type text,
  p_owner_id uuid,
  p_path text,
  p_name text,
  p_mime_type text,
  p_size_bytes bigint
)
returns public.attachments
language plpgsql security definer set search_path = public
as $$
declare
  v_event_id uuid;
begin
  if p_owner_type = 'info_card' then
    select event_id into v_event_id from public.info_cards where id = p_owner_id;
  elsif p_owner_type = 'announcement' then
    select event_id into v_event_id from public.announcements where id = p_owner_id;
  elsif p_owner_type = 'activity' then
    select event_id into v_event_id from public.activities where id = p_owner_id;
  else
    raise exception 'Unsupported attachment';
  end if;

  if v_event_id is null then
    raise exception 'Item not found';
  end if;
  if not public.can_organize_event(v_event_id) then
    raise exception 'Not allowed';
  end if;

  return public._attach(v_event_id, p_owner_type, p_owner_id, null, p_path, p_name, p_mime_type, p_size_bytes);
end;
$$;

-- Returns the storage path so the app can delete the file itself.
create or replace function public.delete_attachment(p_attachment_id uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_row public.attachments;
begin
  select * into v_row from public.attachments where id = p_attachment_id;
  if v_row.id is null then
    raise exception 'File not found';
  end if;
  if not (
    public.can_organize_event(v_row.event_id)
    or (
      v_row.owner_type = 'message'
      and v_row.created_by_participant_id = public.my_participant_id(v_row.event_id)
    )
  ) then
    raise exception 'Not allowed';
  end if;
  delete from public.attachments where id = p_attachment_id;
  return v_row.path;
end;
$$;

create or replace function public._drop_owner_attachments()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.attachments a where a.owner_type = tg_argv[0] and a.owner_id = old.id;
  return old;
end;
$$;

drop trigger if exists info_cards_drop_attachments on public.info_cards;
create trigger info_cards_drop_attachments
  after delete on public.info_cards
  for each row execute function public._drop_owner_attachments('info_card');

drop trigger if exists announcements_drop_attachments on public.announcements;
create trigger announcements_drop_attachments
  after delete on public.announcements
  for each row execute function public._drop_owner_attachments('announcement');

drop trigger if exists activities_drop_attachments on public.activities;
create trigger activities_drop_attachments
  after delete on public.activities
  for each row execute function public._drop_owner_attachments('activity');

drop trigger if exists messages_drop_attachments on public.messages;
create trigger messages_drop_attachments
  after delete on public.messages
  for each row execute function public._drop_owner_attachments('message');

-- ---------------------------------------------------------------------------
-- 10. Chat
-- ---------------------------------------------------------------------------

create or replace function public._main_conversation(p_event_id uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
begin
  select c.id into v_id from public.conversations c where c.event_id = p_event_id and c.is_main;
  if v_id is null then
    insert into public.conversations (event_id, is_group, is_main)
    values (p_event_id, true, true)
    on conflict do nothing
    returning id into v_id;
    if v_id is null then
      select c.id into v_id from public.conversations c where c.event_id = p_event_id and c.is_main;
    end if;
  end if;
  insert into public.conversation_members (conversation_id, participant_id)
  select v_id, p.id from public.participants p where p.event_id = p_event_id
  on conflict do nothing;
  return v_id;
end;
$$;

create or replace function public.open_group_chat(event_id uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
begin
  if event_id is null then
    raise exception 'Missing event';
  end if;
  if not public.is_event_member(event_id) then
    raise exception 'Not allowed';
  end if;
  return public._main_conversation(event_id);
end;
$$;

drop function if exists public.ensure_group_conversation(uuid);

create function public.ensure_group_conversation(p_event_id uuid)
returns table (conversation_id uuid)
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_event_member(p_event_id) then
    raise exception 'Not allowed';
  end if;
  return query select public._main_conversation(p_event_id);
end;
$$;

create or replace function public._are_connected(p_event_id uuid, p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.chat_invites i
    where i.event_id = p_event_id
      and i.status = 'accepted'
      and (
        (i.from_participant_id = p_a and i.to_participant_id = p_b)
        or (i.from_participant_id = p_b and i.to_participant_id = p_a)
      )
  );
$$;

create or replace function public.open_direct_chat(p_other_participant_id uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_me uuid := public.current_guest_participant_id();
  v_event_id uuid := public.current_guest_event_id();
  v_event public.events;
  v_id uuid;
begin
  if v_me is null or v_event_id is null then
    raise exception 'Join an event first';
  end if;
  if p_other_participant_id = v_me then
    raise exception 'Cannot chat with yourself';
  end if;
  if not exists(
    select 1 from public.participants p
    where p.id = p_other_participant_id and p.event_id = v_event_id
  ) then
    raise exception 'User not found';
  end if;

  select * into v_event from public.events where id = v_event_id;
  if v_event.chat_mode = 'off' then
    raise exception 'Chat is disabled';
  end if;
  if v_event.chat_mode = 'private'
     and not public.can_organize_event(v_event_id)
     and not public._are_connected(v_event_id, v_me, p_other_participant_id) then
    raise exception 'Add this user first and wait for them to accept';
  end if;

  select c.id into v_id
  from public.conversations c
  join public.conversation_members m1 on m1.conversation_id = c.id and m1.participant_id = v_me
  join public.conversation_members m2 on m2.conversation_id = c.id and m2.participant_id = p_other_participant_id
  where c.event_id = v_event_id and c.is_group = false
  limit 1;

  if v_id is null then
    insert into public.conversations (event_id, is_group, created_by_participant_id)
    values (v_event_id, false, v_me)
    returning id into v_id;
    insert into public.conversation_members (conversation_id, participant_id, last_read_at) values
      (v_id, v_me, now()),
      (v_id, p_other_participant_id, now());
  end if;

  return v_id;
end;
$$;

create or replace function public.get_or_create_direct_conversation(p_other_participant_id uuid)
returns uuid
language sql security definer set search_path = public
as $$
  select public.open_direct_chat(p_other_participant_id);
$$;

create or replace function public.create_group_chat(p_title text, p_member_ids uuid[])
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_me uuid := public.current_guest_participant_id();
  v_event_id uuid := public.current_guest_event_id();
  v_title text := public._clean(p_title, 80);
  v_id uuid;
begin
  if v_me is null or v_event_id is null then
    raise exception 'Join an event first';
  end if;
  if not public.can_organize_event(v_event_id) then
    raise exception 'Only hosts and helpers can create groups';
  end if;
  if length(v_title) = 0 then
    raise exception 'Group needs a name';
  end if;

  insert into public.conversations (event_id, is_group, title, created_by_participant_id)
  values (v_event_id, true, v_title, v_me)
  returning id into v_id;

  insert into public.conversation_members (conversation_id, participant_id, last_read_at)
  values (v_id, v_me, now());

  with added as (
    insert into public.conversation_members (conversation_id, participant_id, last_read_at)
    select v_id, p.id, now()
    from public.participants p
    where p.event_id = v_event_id
      and p.id = any(coalesce(p_member_ids, '{}'))
      and p.id <> v_me
    on conflict do nothing
    returning participant_id
  )
  insert into public.notifications (event_id, participant_id, kind, title, body, ref_id)
  select v_event_id, a.participant_id, 'group_add', 'Added to group', v_title, v_id
  from added a;

  return v_id;
end;
$$;

-- Rename a group or change who is in it (creator or hosts/helpers).
create or replace function public.update_group_chat(
  p_conversation_id uuid,
  p_title text,
  p_member_ids uuid[]
)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_conv public.conversations;
  v_me uuid;
  v_title text := public._clean(p_title, 80);
begin
  select * into v_conv from public.conversations where id = p_conversation_id;
  if v_conv.id is null or not v_conv.is_group or v_conv.is_main then
    raise exception 'Group not found';
  end if;
  v_me := public.my_participant_id(v_conv.event_id);
  if not (public.can_organize_event(v_conv.event_id) or v_conv.created_by_participant_id = v_me) then
    raise exception 'Not allowed';
  end if;

  if length(v_title) > 0 then
    update public.conversations set title = v_title where id = p_conversation_id;
  end if;

  if p_member_ids is not null then
    delete from public.conversation_members m
    where m.conversation_id = p_conversation_id
      and m.participant_id <> coalesce(v_conv.created_by_participant_id, v_me)
      and m.participant_id <> all(p_member_ids);

    with added as (
      insert into public.conversation_members (conversation_id, participant_id, last_read_at)
      select p_conversation_id, p.id, now()
      from public.participants p
      where p.event_id = v_conv.event_id and p.id = any(p_member_ids)
      on conflict do nothing
      returning participant_id
    )
    insert into public.notifications (event_id, participant_id, kind, title, body, ref_id)
    select v_conv.event_id, a.participant_id, 'group_add', 'Added to group',
           coalesce(nullif(v_title, ''), v_conv.title, ''), p_conversation_id
    from added a
    where a.participant_id is distinct from v_me;
  end if;

  return true;
end;
$$;

create or replace function public.delete_group_chat(p_conversation_id uuid)
returns text[]
language plpgsql security definer set search_path = public
as $$
declare
  v_conv public.conversations;
  v_paths text[];
begin
  select * into v_conv from public.conversations where id = p_conversation_id;
  if v_conv.id is null or not v_conv.is_group or v_conv.is_main then
    raise exception 'Group not found';
  end if;
  if not (
    public.can_organize_event(v_conv.event_id)
    or v_conv.created_by_participant_id = public.my_participant_id(v_conv.event_id)
  ) then
    raise exception 'Not allowed';
  end if;

  select coalesce(array_agg(a.path), '{}') into v_paths
  from public.attachments a where a.conversation_id = p_conversation_id;

  delete from public.notifications where ref_id = p_conversation_id;
  delete from public.conversations where id = p_conversation_id;
  return v_paths;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_me uuid := public.current_guest_participant_id();
begin
  if v_me is null then
    raise exception 'Join an event first';
  end if;
  update public.conversation_members
  set last_read_at = now()
  where conversation_id = p_conversation_id and participant_id = v_me;

  update public.notifications
  set read_at = now()
  where participant_id = v_me
    and ref_id = p_conversation_id
    and kind in ('message', 'group_add')
    and read_at is null;
  return true;
end;
$$;

-- Send a message, optionally with files already uploaded to
-- event-files/{event}/chat/{conversation}/... (p_attachments: [{path,name,mime_type,size_bytes}]).
drop function if exists public.send_message(uuid, text);
drop function if exists public.send_message(uuid, text, jsonb);

create function public.send_message(
  p_conversation_id uuid,
  p_body text,
  p_attachments jsonb default '[]'::jsonb
)
returns public.messages
language plpgsql security definer set search_path = public
as $$
declare
  v_conv public.conversations;
  v_event public.events;
  v_me uuid;
  v_row public.messages;
  v_body text := left(coalesce(btrim(p_body), ''), 4000);
  v_files jsonb := coalesce(p_attachments, '[]'::jsonb);
  v_file jsonb;
  v_sender text;
  v_other uuid;
begin
  select * into v_conv from public.conversations where id = p_conversation_id;
  if v_conv.id is null then
    raise exception 'Conversation not found';
  end if;
  v_me := public.my_participant_id(v_conv.event_id);
  if v_me is null or not exists(
    select 1 from public.conversation_members m
    where m.conversation_id = p_conversation_id and m.participant_id = v_me
  ) then
    raise exception 'Not allowed';
  end if;

  select * into v_event from public.events where id = v_conv.event_id;
  if v_event.chat_mode = 'off' and not public.can_organize_event(v_conv.event_id) then
    raise exception 'Chat is disabled';
  end if;

  if jsonb_typeof(v_files) <> 'array' then
    v_files := '[]'::jsonb;
  end if;
  if length(v_body) = 0 and jsonb_array_length(v_files) = 0 then
    raise exception 'Write a message';
  end if;
  if jsonb_array_length(v_files) > 6 then
    raise exception 'Send up to 6 files at a time';
  end if;

  insert into public.messages (conversation_id, sender_participant_id, body)
  values (p_conversation_id, v_me, v_body)
  returning * into v_row;

  for v_file in select * from jsonb_array_elements(v_files) loop
    perform public._attach(
      v_conv.event_id, 'message', v_row.id, p_conversation_id,
      v_file->>'path', v_file->>'name', v_file->>'mime_type',
      nullif(v_file->>'size_bytes', '')::bigint
    );
  end loop;

  update public.conversation_members
  set last_read_at = now()
  where conversation_id = p_conversation_id and participant_id = v_me;

  -- Group chats use the unread badge; only direct messages raise a bell notification,
  -- and repeated messages update the same unread notification instead of piling up.
  if not v_conv.is_group then
    select p.display_name into v_sender from public.participants p where p.id = v_me;
    for v_other in
      select m.participant_id from public.conversation_members m
      where m.conversation_id = p_conversation_id and m.participant_id <> v_me
    loop
      update public.notifications n
      set title = coalesce(v_sender, 'New message'),
          body = case when length(v_body) > 0 then left(v_body, 80) else 'Sent a file' end,
          created_at = now()
      where n.participant_id = v_other
        and n.kind = 'message'
        and n.ref_id = p_conversation_id
        and n.read_at is null;
      if not found then
        insert into public.notifications (event_id, participant_id, kind, title, body, ref_id)
        values (
          v_conv.event_id, v_other, 'message', coalesce(v_sender, 'New message'),
          case when length(v_body) > 0 then left(v_body, 80) else 'Sent a file' end,
          p_conversation_id
        );
      end if;
    end loop;
  end if;

  return v_row;
end;
$$;

-- The sender (or a host/helper) can remove a message. It stays as "message deleted".
create or replace function public.delete_message(p_message_id uuid)
returns text[]
language plpgsql security definer set search_path = public
as $$
declare
  v_msg public.messages;
  v_conv public.conversations;
  v_paths text[];
begin
  select * into v_msg from public.messages where id = p_message_id;
  if v_msg.id is null then
    raise exception 'Message not found';
  end if;
  select * into v_conv from public.conversations where id = v_msg.conversation_id;
  if not (
    v_msg.sender_participant_id = public.my_participant_id(v_conv.event_id)
    or public.can_organize_event(v_conv.event_id)
  ) then
    raise exception 'Not allowed';
  end if;

  select coalesce(array_agg(a.path), '{}') into v_paths
  from public.attachments a
  where a.owner_type = 'message' and a.owner_id = p_message_id;

  delete from public.attachments a where a.owner_type = 'message' and a.owner_id = p_message_id;
  update public.messages set body = '', deleted_at = now() where id = p_message_id;
  return v_paths;
end;
$$;

-- The chat list in one call: my conversations with members, last message and unread count.
create or replace function public.list_my_conversations(p_event_id uuid)
returns table (
  id uuid,
  event_id uuid,
  is_group boolean,
  is_main boolean,
  title text,
  created_by_participant_id uuid,
  created_at timestamptz,
  member_ids uuid[],
  my_last_read_at timestamptz,
  last_message_id uuid,
  last_message_body text,
  last_message_at timestamptz,
  last_message_sender_id uuid,
  last_message_deleted boolean,
  last_message_files int,
  unread_count int
)
language sql stable security definer set search_path = public
as $$
  select
    c.id,
    c.event_id,
    c.is_group,
    c.is_main,
    c.title,
    c.created_by_participant_id,
    c.created_at,
    (select array_agg(m2.participant_id) from public.conversation_members m2 where m2.conversation_id = c.id),
    m.last_read_at,
    lm.id,
    lm.body,
    lm.created_at,
    lm.sender_participant_id,
    lm.deleted_at is not null,
    (
      select count(*)::int from public.attachments a
      where a.owner_type = 'message' and a.owner_id = lm.id
    ),
    (
      select count(*)::int
      from public.messages x
      where x.conversation_id = c.id
        and x.sender_participant_id <> m.participant_id
        and x.deleted_at is null
        and x.created_at > coalesce(m.last_read_at, 'epoch'::timestamptz)
    )
  from public.guest_links gl
  join public.conversation_members m on m.participant_id = gl.participant_id
  join public.conversations c on c.id = m.conversation_id and c.event_id = p_event_id
  left join lateral (
    select x.id, x.body, x.created_at, x.sender_participant_id, x.deleted_at
    from public.messages x
    where x.conversation_id = c.id
    order by x.created_at desc
    limit 1
  ) lm on true
  where gl.user_id = auth.uid() and gl.event_id = p_event_id;
$$;

create or replace function public.send_chat_invite(p_to_participant_id uuid)
returns public.chat_invites
language plpgsql security definer set search_path = public
as $$
declare
  v_from uuid := public.current_guest_participant_id();
  v_event_id uuid := public.current_guest_event_id();
  v_event public.events;
  v_row public.chat_invites;
  v_from_name text;
begin
  if v_from is null or v_event_id is null then
    raise exception 'Join an event first';
  end if;
  select * into v_event from public.events where id = v_event_id;
  if v_event.chat_mode = 'off' then
    raise exception 'Chat is disabled';
  end if;
  if not exists(
    select 1 from public.participants p where p.id = p_to_participant_id and p.event_id = v_event_id
  ) then
    raise exception 'Participant not found';
  end if;
  if p_to_participant_id = v_from then
    raise exception 'That is your own ID';
  end if;
  if public._are_connected(v_event_id, v_from, p_to_participant_id) then
    raise exception 'You are already connected';
  end if;

  -- One open invite per pair
  select * into v_row
  from public.chat_invites i
  where i.event_id = v_event_id
    and i.status = 'pending'
    and i.from_participant_id = v_from
    and i.to_participant_id = p_to_participant_id
  limit 1;
  if v_row.id is not null then
    return v_row;
  end if;

  insert into public.chat_invites (event_id, from_participant_id, to_participant_id, status)
  values (v_event_id, v_from, p_to_participant_id, 'pending')
  returning * into v_row;

  select display_name into v_from_name from public.participants where id = v_from;
  insert into public.notifications (event_id, participant_id, kind, title, body, ref_id)
  values (
    v_event_id, p_to_participant_id, 'invite', 'Chat invite',
    coalesce(v_from_name, 'Someone') || ' wants to chat', v_row.id
  );

  return v_row;
end;
$$;

create or replace function public.send_chat_invite_by_code(p_chat_id text)
returns public.chat_invites
language plpgsql security definer set search_path = public
as $$
declare
  v_event_id uuid := public.current_guest_event_id();
  v_to uuid;
begin
  select p.id into v_to
  from public.participants p
  where p.event_id = v_event_id and p.chat_id = btrim(p_chat_id)
  limit 1;
  if v_to is null then
    raise exception 'No user with that chat ID';
  end if;
  return public.send_chat_invite(v_to);
end;
$$;

create or replace function public.respond_to_invite(p_invite_id uuid, p_accept boolean)
returns public.chat_invites
language plpgsql security definer set search_path = public
as $$
declare
  v_me uuid := public.current_guest_participant_id();
  v_invite public.chat_invites;
  v_conversation_id uuid;
begin
  select * into v_invite from public.chat_invites where id = p_invite_id;
  if v_invite.id is null or v_invite.to_participant_id is distinct from v_me then
    raise exception 'Invite not found';
  end if;

  update public.chat_invites
  set status = case when p_accept then 'accepted' else 'declined' end
  where id = p_invite_id
  returning * into v_invite;

  update public.notifications
  set read_at = now()
  where ref_id = p_invite_id and participant_id = v_me and read_at is null;

  if p_accept then
    select c.id into v_conversation_id
    from public.conversations c
    join public.conversation_members m1 on m1.conversation_id = c.id and m1.participant_id = v_invite.from_participant_id
    join public.conversation_members m2 on m2.conversation_id = c.id and m2.participant_id = v_invite.to_participant_id
    where c.event_id = v_invite.event_id and c.is_group = false
    limit 1;

    if v_conversation_id is null then
      insert into public.conversations (event_id, is_group, created_by_participant_id)
      values (v_invite.event_id, false, v_invite.from_participant_id)
      returning id into v_conversation_id;
      insert into public.conversation_members (conversation_id, participant_id) values
        (v_conversation_id, v_invite.from_participant_id),
        (v_conversation_id, v_invite.to_participant_id);
    end if;
  end if;

  return v_invite;
end;
$$;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns boolean
language sql security definer set search_path = public
as $$
  update public.notifications
  set read_at = now()
  where id = p_notification_id
    and participant_id = public.current_guest_participant_id()
    and read_at is null;
  select true;
$$;

create or replace function public.mark_all_notifications_read()
returns boolean
language sql security definer set search_path = public
as $$
  update public.notifications
  set read_at = now()
  where participant_id = public.current_guest_participant_id()
    and read_at is null;
  select true;
$$;

-- ---------------------------------------------------------------------------
-- 11. Row level security — every table is read-only for the app and scoped to the
--     caller's own event / conversation. All writes go through the functions above.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;
alter table public.plan_limits enable row level security;
alter table public.events enable row level security;
alter table public.participants enable row level security;
alter table public.guest_links enable row level security;
alter table public.activities enable row level security;
alter table public.bookings enable row level security;
alter table public.announcements enable row level security;
alter table public.info_cards enable row level security;
alter table public.attachments enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.chat_invites enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.auth_attempts enable row level security;

-- Drop every existing policy on the app tables so nothing older and looser survives
do $$
declare
  r record;
begin
  for r in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'profiles', 'tenants', 'tenant_members', 'plan_limits', 'events', 'participants',
        'guest_links', 'activities', 'bookings', 'announcements', 'info_cards', 'attachments',
        'conversations', 'conversation_members', 'chat_invites', 'messages', 'notifications',
        'auth_attempts'
      )
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Accounts: only your own (emails are never visible to other people)
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid());

create policy tenants_select on public.tenants for select to authenticated
  using (owner_user_id = auth.uid() or public.is_tenant_member(id));

create policy tenant_members_select on public.tenant_members for select to authenticated
  using (user_id = auth.uid() or public.is_tenant_member(tenant_id));

create policy plan_limits_select on public.plan_limits for select to authenticated
  using (true);

create policy events_select on public.events for select to authenticated
  using (host_id = auth.uid() or public.is_event_member(id));

create policy participants_select on public.participants for select to authenticated
  using (public.is_event_member(event_id));

create policy guest_links_select on public.guest_links for select to authenticated
  using (user_id = auth.uid());
create policy guest_links_delete on public.guest_links for delete to authenticated
  using (user_id = auth.uid());

create policy activities_select on public.activities for select to authenticated
  using (public.is_event_member(event_id));

create policy bookings_select on public.bookings for select to authenticated
  using (
    exists(
      select 1 from public.activities a
      where a.id = activity_id and public.is_event_member(a.event_id)
    )
  );

create policy announcements_select on public.announcements for select to authenticated
  using (public.is_event_member(event_id));

create policy info_cards_select on public.info_cards for select to authenticated
  using (public.is_event_member(event_id));

create policy attachments_select on public.attachments for select to authenticated
  using (
    case
      when owner_type = 'message' then public.is_conversation_member(conversation_id)
      else public.is_event_member(event_id)
    end
  );

-- Chat is private to the people in each conversation
create policy conversations_select on public.conversations for select to authenticated
  using (public.is_conversation_member(id));

create policy conversation_members_select on public.conversation_members for select to authenticated
  using (public.is_conversation_member(conversation_id));

create policy messages_select on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id));

create policy chat_invites_select on public.chat_invites for select to authenticated
  using (
    from_participant_id = public.current_guest_participant_id()
    or to_participant_id = public.current_guest_participant_id()
  );

create policy notifications_select on public.notifications for select to authenticated
  using (participant_id = public.current_guest_participant_id());

-- Table privileges: signed-out visitors get nothing; signed-in users can only read.
revoke all on all tables in schema public from anon;
revoke all on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;
grant delete on public.guest_links to authenticated;
revoke all on public.auth_attempts from authenticated;

-- People: password hashes and private details are not readable from the table at all.
-- The app reads people through list_event_people(), which decides who may see what.
revoke select on public.participants from authenticated;
grant select (
  id, event_id, display_name, chat_id, role, avatar_uri, group_name, about, has_password, created_at
) on public.participants to authenticated;

-- Event password hashes stay on the server too
revoke select on public.events from authenticated;
grant select (
  id, code, name, description, host_id, tenant_id, chat_mode, starts_at, ends_at,
  address, map_url, info_body, venue_name, contact_name, contact_phone, cover_path,
  has_password, created_at
) on public.events to authenticated;

-- ---------------------------------------------------------------------------
-- 12. File storage: one private bucket, every path starts with the event id.
--     {event}/info|news|activity|cover/...      hosts & helpers write, event members read
--     {event}/chat/{conversation}/...           only people in that conversation
--     {event}/avatars/{participant}/...         the person writes, event members read
--     accounts/{user}/...                       a host's own account photo, private to them
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-files',
  'event-files',
  false,
  26214400,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
    'application/pdf',
    'text/plain', 'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public._uuid_or_null(p_value text)
returns uuid
language plpgsql immutable
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

create or replace function public.storage_can_read(p_name text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_parts text[] := string_to_array(p_name, '/');
  v_event uuid;
  v_conv uuid;
begin
  if coalesce(array_length(v_parts, 1), 0) < 3 then
    return false;
  end if;
  -- A host's own account photo
  if v_parts[1] = 'accounts' then
    return v_parts[2] = auth.uid()::text;
  end if;
  v_event := public._uuid_or_null(v_parts[1]);
  if v_event is null or not public.is_event_member(v_event) then
    return false;
  end if;

  if v_parts[2] = 'chat' then
    v_conv := public._uuid_or_null(v_parts[3]);
    return v_conv is not null
      and array_length(v_parts, 1) >= 4
      and exists(select 1 from public.conversations c where c.id = v_conv and c.event_id = v_event)
      and public.is_conversation_member(v_conv);
  end if;

  return v_parts[2] in ('info', 'news', 'activity', 'cover', 'avatars');
end;
$$;

create or replace function public.storage_can_write(p_name text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_parts text[] := string_to_array(p_name, '/');
  v_event uuid;
  v_ref uuid;
begin
  if coalesce(array_length(v_parts, 1), 0) < 3 or p_name like '%..%' then
    return false;
  end if;
  -- A host's own account photo (guests have no account)
  if v_parts[1] = 'accounts' then
    return v_parts[2] = auth.uid()::text
      and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
  end if;
  v_event := public._uuid_or_null(v_parts[1]);
  if v_event is null or not public.is_event_member(v_event) then
    return false;
  end if;

  if v_parts[2] in ('info', 'news', 'activity', 'cover') then
    return public.can_organize_event(v_event);
  end if;

  if array_length(v_parts, 1) < 4 then
    return false;
  end if;
  v_ref := public._uuid_or_null(v_parts[3]);
  if v_ref is null then
    return false;
  end if;

  if v_parts[2] = 'chat' then
    return exists(select 1 from public.conversations c where c.id = v_ref and c.event_id = v_event)
      and public.is_conversation_member(v_ref);
  end if;

  if v_parts[2] = 'avatars' then
    return v_ref = public.my_participant_id(v_event)
      or (
        public.can_manage_event(v_event)
        and exists(select 1 from public.participants p where p.id = v_ref and p.event_id = v_event)
      );
  end if;

  return false;
end;
$$;

create or replace function public.storage_can_delete(p_name text, p_owner text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  v_parts text[] := string_to_array(p_name, '/');
  v_event uuid;
begin
  if coalesce(array_length(v_parts, 1), 0) < 3 then
    return false;
  end if;
  if v_parts[1] = 'accounts' then
    return v_parts[2] = auth.uid()::text;
  end if;
  v_event := public._uuid_or_null(v_parts[1]);
  if v_event is null then
    return false;
  end if;
  if public.can_organize_event(v_event) then
    return true;
  end if;
  -- Guests can only remove what they uploaded themselves
  return p_owner = auth.uid()::text and public.storage_can_write(p_name);
end;
$$;

drop policy if exists event_files_select on storage.objects;
create policy event_files_select on storage.objects for select to authenticated
  using (bucket_id = 'event-files' and public.storage_can_read(name));

drop policy if exists event_files_insert on storage.objects;
create policy event_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'event-files' and public.storage_can_write(name));

drop policy if exists event_files_delete on storage.objects;
create policy event_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'event-files' and public.storage_can_delete(name, owner_id));

-- Function privileges: signed-out visitors can only look up an event by code.
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function public.find_event_by_code(text) to anon;
grant execute on function public.list_event_participants(text, text) to anon;

-- Internal helpers are not callable from the app
revoke execute on function public._notify_event(uuid, text, text, text, uuid, uuid) from authenticated;
revoke execute on function public._notify_booked(uuid, text, text, text) from authenticated;
revoke execute on function public._auth_locked(text, uuid) from authenticated;
revoke execute on function public._auth_failed(text, uuid) from authenticated;
revoke execute on function public._hash_password(text) from authenticated;
revoke execute on function public._password_ok(text, text) from authenticated;
revoke execute on function public._ensure_tenant(uuid) from authenticated;
revoke execute on function public._event_limits(uuid) from authenticated;
revoke execute on function public._promote_waitlist(uuid) from authenticated;
revoke execute on function public._attach(uuid, text, uuid, uuid, text, text, text, bigint) from authenticated;
revoke execute on function public._main_conversation(uuid) from authenticated;
revoke execute on function public._are_connected(uuid, uuid, uuid) from authenticated;
revoke execute on function public._drop_owner_attachments() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;

-- ---------------------------------------------------------------------------
-- 13. Live updates
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'messages', 'bookings', 'activities', 'announcements', 'participants', 'notifications',
    'chat_invites', 'conversations', 'conversation_members', 'info_cards', 'attachments', 'events'
  ] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_object then null;
    end;
  end loop;
end $$;

notify pgrst, 'reload schema';
