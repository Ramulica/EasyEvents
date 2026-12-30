-- Host/admin can update event details, dates, chat mode, and optional password.
-- Run in the Supabase SQL Editor.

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
    name = trim(p_name),
    description = coalesce(p_description, ''),
    starts_at = p_starts_at,
    ends_at = p_ends_at,
    chat_mode = p_chat_mode,
    password_hash = case
      when p_clear_password then null
      when p_password is null or length(trim(p_password)) = 0 then password_hash
      else extensions.crypt(p_password, extensions.gen_salt('bf'))
    end
  where id = p_event_id
  returning * into row;

  return row;
end;
$$;

grant execute on function public.update_event_settings(uuid, text, text, timestamptz, timestamptz, public.chat_mode, text, boolean) to authenticated;
