-- Refresh (or create) event code TEST123 as a 7-day camping trip with daily activities.
-- Run in the Supabase SQL Editor.

create or replace function public.clear_event_activities(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_manage_event(p_event_id) then
    raise exception 'Not allowed';
  end if;
  delete from public.bookings
  where activity_id in (select id from public.activities where event_id = p_event_id);
  delete from public.activities where event_id = p_event_id;
end;
$$;

grant execute on function public.clear_event_activities(uuid) to authenticated;

do $$
declare
  v_event_id uuid;
  v_host_id uuid;
  v_start date := (current_date + 1); -- tomorrow
  v_end date := (current_date + 7);   -- 7 calendar days from start
  v_day int;
  v_has_tenant boolean;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'events' and column_name = 'tenant_id'
  ) into v_has_tenant;

  select id into v_event_id
  from public.events
  where upper(code) = 'TEST123'
  limit 1;

  if v_event_id is null then
    select id into v_host_id from public.profiles order by created_at asc limit 1;
    if v_host_id is null then
      raise exception 'No profile found. Create a member account first, then re-run this script.';
    end if;

    if v_has_tenant then
      execute $sql$
        insert into public.events (
          code, name, description, host_id, tenant_id, password_hash, chat_mode, starts_at, ends_at
        ) values (
          'TEST123',
          'Mountain Trail Camping',
          'Seven days of camping: hikes, kayak, meals, campfires, and free time. Guests join with code TEST123.',
          $1,
          (select tenant_id from public.profiles where id = $1),
          null,
          'open',
          (($2 + time '09:00') at time zone 'Europe/Bucharest'),
          (($3 + time '21:00') at time zone 'Europe/Bucharest')
        )
        returning id
      $sql$
      into v_event_id
      using v_host_id, v_start, v_end;
    else
      insert into public.events (
        code, name, description, host_id, password_hash, chat_mode, starts_at, ends_at
      ) values (
        'TEST123',
        'Mountain Trail Camping',
        'Seven days of camping: hikes, kayak, meals, campfires, and free time. Guests join with code TEST123.',
        v_host_id,
        null,
        'open',
        (v_start + time '09:00') at time zone 'Europe/Bucharest',
        (v_end + time '21:00') at time zone 'Europe/Bucharest'
      )
      returning id into v_event_id;
    end if;

    insert into public.participants (event_id, display_name, role, chat_id)
    select
      v_event_id,
      coalesce(p.name, 'Camp Host'),
      case
        when exists (
          select 1
          from pg_enum e
          join pg_type t on t.oid = e.enumtypid
          where t.typname = 'participant_role' and e.enumlabel = 'admin'
        ) then 'admin'::public.participant_role
        else 'host'::public.participant_role
      end,
      upper(substr(md5(random()::text), 1, 6))
    from public.profiles p
    where p.id = v_host_id
      and not exists (
        select 1 from public.participants x where x.event_id = v_event_id
      );
  else
    update public.events
    set
      name = 'Mountain Trail Camping',
      description = 'Seven days of camping: hikes, kayak, meals, campfires, and free time. Guests join with code TEST123.',
      chat_mode = 'open',
      starts_at = (v_start + time '09:00') at time zone 'Europe/Bucharest',
      ends_at = (v_end + time '21:00') at time zone 'Europe/Bucharest'
    where id = v_event_id;
  end if;

  delete from public.bookings
  where activity_id in (select id from public.activities where event_id = v_event_id);

  delete from public.activities where event_id = v_event_id;

  for v_day in 0..6 loop
    insert into public.activities (event_id, title, description, location, starts_at, ends_at, capacity)
    values (
      v_event_id,
      case v_day
        when 0 then 'Camp check-in & welcome circle'
        when 1 then 'Sunrise yoga'
        when 2 then 'Trail breakfast hike'
        when 3 then 'Orienteering workshop'
        when 4 then 'Birdwatching walk'
        when 5 then 'Team challenge course'
        else 'Pack-up briefing'
      end,
      case v_day
        when 0 then 'Arrive, pitch tents, meet your cabin / tent group.'
        when 1 then 'Gentle stretch session overlooking the lake.'
        when 2 then 'Short hike with hot cocoa at the lookout.'
        when 3 then 'Map reading and compass basics in the woods.'
        when 4 then 'Quiet morning walk with binoculars.'
        when 5 then 'Friendly outdoor games and relays.'
        else 'How to leave camp clean — roles for departure day.'
      end,
      case v_day
        when 0 then 'Main Lawn'
        when 1 then 'Lake Deck'
        when 2 then 'North Trailhead'
        when 3 then 'Forest Clearing'
        when 4 then 'Wetland Path'
        when 5 then 'Sports Field'
        else 'Dining Hall'
      end,
      ((v_start + v_day) + time '09:00') at time zone 'Europe/Bucharest',
      ((v_start + v_day) + time '10:30') at time zone 'Europe/Bucharest',
      40
    );

    insert into public.activities (event_id, title, description, location, starts_at, ends_at, capacity)
    values (
      v_event_id,
      case v_day
        when 0 then 'Camp tour & safety brief'
        when 1 then 'Kayak adventure'
        when 2 then 'Swim & free lake time'
        when 3 then 'Craft workshop'
        when 4 then 'Mountain bike loop'
        when 5 then 'Photo scavenger hunt'
        else 'Farewell picnic prep'
      end,
      case v_day
        when 0 then 'Walk the grounds: kitchens, docks, first-aid, quiet hours.'
        when 1 then 'Guided paddle around the cove — life jackets provided.'
        when 2 then 'Lifeguarded swim slot; bring towel and sunscreen.'
        when 3 then 'Make a camp token / bracelet to take home.'
        when 4 then 'Easy dirt loop with helmets (limited bikes).'
        when 5 then 'Find the listed camp landmarks in small teams.'
        else 'Help set tables and pack shared gear.'
      end,
      case v_day
        when 0 then 'Camp Office'
        when 1 then 'Boat Dock'
        when 2 then 'Swim Beach'
        when 3 then 'Craft Barn'
        when 4 then 'Bike Shed'
        when 5 then 'Whole Camp'
        else 'Picnic Grove'
      end,
      ((v_start + v_day) + time '11:30') at time zone 'Europe/Bucharest',
      ((v_start + v_day) + time '13:30') at time zone 'Europe/Bucharest',
      case when v_day in (1, 4) then 12 else 30 end
    );

    insert into public.activities (event_id, title, description, location, starts_at, ends_at, capacity)
    values (
      v_event_id,
      case v_day
        when 0 then 'Opening campfire'
        when 1 then 'Stargazing'
        when 2 then 'Campfire stories'
        when 3 then 'Talent night'
        when 4 then 'Night hike (lanterns)'
        when 5 then 'Closing campfire & awards'
        else 'Quiet wind-down'
      end,
      case v_day
        when 0 then 'Songs, marshmallows, and cabin cheers.'
        when 1 then 'Blankets on the field — phones on airplane mode.'
        when 2 then 'Story circle and hot chocolate.'
        when 3 then 'Optional acts under 3 minutes. Cheer loudly.'
        when 4 then 'Short guided walk after dark (bring a light).'
        when 5 then 'Certificates, thank-yous, last songs.'
        else 'Early night before departure morning.'
      end,
      case v_day
        when 4 then 'West Trail'
        when 6 then 'Cabin Porches'
        else 'Fire Pit'
      end,
      ((v_start + v_day) + time '19:00') at time zone 'Europe/Bucharest',
      ((v_start + v_day) + time '21:00') at time zone 'Europe/Bucharest',
      40
    );
  end loop;

  delete from public.announcements where event_id = v_event_id;
  insert into public.announcements (event_id, title, body, created_by_host_id)
  values (
    v_event_id,
    'Welcome to Mountain Trail Camping',
    'Code TEST123 is live for 7 days starting tomorrow. Open Calendar to book kayak, hikes, and campfires. Dinner is at 18:30 in the dining hall every evening.',
    (select host_id from public.events where id = v_event_id)
  );

  raise notice 'TEST123 camping event ready. event_id=% period=% to %', v_event_id, v_start, v_end;
end $$;
