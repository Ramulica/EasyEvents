import {
  atCampDay,
  CAMPING_ACTIVITIES,
  CAMPING_EVENT,
  campingWindow,
} from './campingSchedule';
import {
  newAccountFilePath,
  newFilePath,
  removeFiles,
  uploadFile,
  type FileFolder,
  type PickedFile,
} from './files';
import {
  isMissingSchema,
  mapActivity,
  mapAnnouncement,
  mapAttachment,
  mapBooking,
  mapConversation,
  mapConversationSummary,
  mapEvent,
  mapInfoCard,
  mapInvite,
  mapMessage,
  mapNotification,
  mapParticipant,
  mapPlanUsage,
  mapProfile,
  mapTenant,
  rpcError,
  UPGRADE_HINT,
} from './mappers';
import { requireSupabase } from './supabase';
import type {
  Activity,
  ActivityInput,
  Announcement,
  AppNotification,
  Attachment,
  AttachmentOwner,
  Booking,
  ChatInvite,
  ChatMode,
  Conversation,
  EventRecord,
  InfoCard,
  LastMessage,
  MembershipAccount,
  Message,
  Participant,
  ParticipantRole,
  PlanUsage,
  Tenant,
} from './types';

// Explicit column lists: the database does not let the app read password hashes.
const EVENT_COLUMNS =
  'id, code, name, description, host_id, tenant_id, chat_mode, starts_at, ends_at, address, map_url, info_body, venue_name, contact_name, contact_phone, cover_path, has_password, created_at';
const PEOPLE_COLUMNS =
  'id, event_id, display_name, chat_id, role, avatar_uri, group_name, about, has_password, created_at';

const first = <T,>(data: T | T[] | null | undefined): T | null =>
  Array.isArray(data) ? (data[0] ?? null) : (data ?? null);

/** Features that only exist after supabase/upgrade_v2.sql get a clear message instead of a raw error. */
function featureError(error: { message?: string; code?: string } | null, fallback: string) {
  return isMissingSchema(error) ? new Error(UPGRADE_HINT) : rpcError(error, fallback);
}

// ---------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------

export async function fetchProfile(userId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw rpcError(error, 'Could not load profile');
  return data ? mapProfile(data) : null;
}

export async function ensureTenantForUser(userId: string): Promise<Tenant | null> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('ensure_tenant_for_user', { p_user_id: userId });
  if (error) {
    console.warn('Workspace check skipped', error.message);
    return null;
  }
  return data ? mapTenant(data) : null;
}

export async function fetchTenant(tenantId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle();
  if (error) throw rpcError(error, 'Could not load workspace');
  return data ? mapTenant(data) : null;
}

export async function fetchPlanUsage(): Promise<PlanUsage | null> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('my_plan_usage');
  const row = first(data as any);
  if (error || !row) return null;
  return mapPlanUsage(row);
}

export async function signUpMember(input: { name: string; email: string; password: string }) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: { data: { name: input.name.trim() } },
  });
  if (error) throw rpcError(error, 'Could not create account');
  if (!data.user) throw new Error('Could not create account');

  // The database creates the profile and workspace; this only makes sure the name is right.
  if (data.session) {
    await supabase.rpc('update_own_profile', { p_name: input.name.trim(), p_avatar_uri: null });
    await ensureTenantForUser(data.user.id);
  }
  return data.user;
}

export async function signInMember(input: { email: string; password: string }) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: input.email.trim().toLowerCase(),
    password: input.password,
  });
  if (error) throw rpcError(error, 'Invalid email or password');
  return data.user;
}

export async function signOutAll() {
  const supabase = requireSupabase();
  await supabase.auth.signOut();
}

export async function updateProfile(input: { name?: string; avatarUri?: string | null }) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('update_own_profile', {
    p_name: input.name ?? null,
    p_avatar_uri: input.avatarUri ?? null,
  });
  if (error) throw rpcError(error, 'Could not update profile');
  return mapProfile(data);
}

/** Uploads a new account photo and returns its storage path. */
export async function uploadAccountAvatar(userId: string, file: PickedFile) {
  const path = newAccountFilePath(userId, file.name);
  await uploadFile(path, file);
  return path;
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

async function selectEvents(filter: { hostId?: string; eventId?: string }) {
  const supabase = requireSupabase();
  const run = (columns: string) => {
    let query = supabase.from('events').select(columns);
    if (filter.hostId) query = query.eq('host_id', filter.hostId);
    if (filter.eventId) query = query.eq('id', filter.eventId);
    return query.order('created_at', { ascending: false });
  };
  let res = await run(EVENT_COLUMNS);
  // Older database: the new columns do not exist yet
  if (res.error && isMissingSchema(res.error)) res = await run('*');
  if (res.error) throw rpcError(res.error, 'Could not load events');
  return (res.data ?? []).map(mapEvent);
}

export async function fetchHostedEvents(hostId: string) {
  return selectEvents({ hostId });
}

export async function fetchEvent(eventId: string) {
  const rows = await selectEvents({ eventId });
  return rows[0] ?? null;
}

/** People count per hosted event, for the "Your events" list. */
export async function fetchEventCounts(): Promise<Record<string, number>> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('my_event_counts');
  if (error) return {};
  const counts: Record<string, number> = {};
  for (const row of (data ?? []) as { event_id: string; people_count: number }[]) {
    counts[row.event_id] = row.people_count;
  }
  return counts;
}

export async function createEvent(input: {
  name: string;
  description: string;
  password?: string;
  chatMode: ChatMode;
  startsAt: string;
  endsAt: string;
}) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('create_event', {
    p_name: input.name,
    p_description: input.description,
    p_password: input.password ?? null,
    p_chat_mode: input.chatMode,
    p_starts_at: input.startsAt,
    p_ends_at: input.endsAt,
  });
  if (error) throw rpcError(error, 'Could not create event');
  return mapEvent(data);
}

export async function updateEventSettings(input: {
  eventId: string;
  name: string;
  description: string;
  startsAt: string;
  endsAt: string;
  chatMode: ChatMode;
  password?: string;
  clearPassword?: boolean;
}) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('update_event_settings', {
    p_event_id: input.eventId,
    p_name: input.name,
    p_description: input.description,
    p_starts_at: input.startsAt,
    p_ends_at: input.endsAt,
    p_chat_mode: input.chatMode,
    p_password: input.password ?? null,
    p_clear_password: Boolean(input.clearPassword),
  });
  if (error) throw featureError(error, 'Could not update event');
  const row = first(data as any);
  if (!row) throw new Error('Could not update event');
  return mapEvent(row);
}

export type EventDetailsPatch = Partial<{
  venueName: string;
  address: string;
  mapUrl: string;
  infoBody: string;
  contactName: string;
  contactPhone: string;
  coverPath: string;
}>;

export async function updateEventDetails(eventId: string, patch: EventDetailsPatch) {
  const supabase = requireSupabase();
  const payload: Record<string, string> = {};
  if (patch.venueName !== undefined) payload.venue_name = patch.venueName;
  if (patch.address !== undefined) payload.address = patch.address;
  if (patch.mapUrl !== undefined) payload.map_url = patch.mapUrl;
  if (patch.infoBody !== undefined) payload.info_body = patch.infoBody;
  if (patch.contactName !== undefined) payload.contact_name = patch.contactName;
  if (patch.contactPhone !== undefined) payload.contact_phone = patch.contactPhone;
  if (patch.coverPath !== undefined) payload.cover_path = patch.coverPath;

  const { data, error } = await supabase.rpc('update_event_details', {
    p_event_id: eventId,
    p_patch: payload,
  });
  if (error) throw featureError(error, 'Could not save event details');
  const row = first(data as any);
  if (!row) throw new Error('Could not save event details');
  return mapEvent(row);
}

/** Uploads a new cover image and points the event at it. */
export async function setEventCover(eventId: string, file: PickedFile | null, previousPath?: string) {
  let coverPath = '';
  if (file) {
    coverPath = newFilePath(eventId, 'cover', file.name);
    await uploadFile(coverPath, file);
  }
  try {
    const event = await updateEventDetails(eventId, { coverPath });
    if (previousPath && previousPath !== coverPath) await removeFiles([previousPath]);
    return event;
  } catch (error) {
    if (coverPath) await removeFiles([coverPath]);
    throw error;
  }
}

export async function setChatMode(eventId: string, chatMode: ChatMode) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('set_chat_mode', {
    p_event_id: eventId,
    p_chat_mode: chatMode,
  });
  if (error) throw rpcError(error, 'Could not update chat mode');
  return mapEvent(data);
}

export async function deleteEvent(eventId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('delete_event', { p_event_id: eventId });
  if (error) throw featureError(error, 'Could not delete event');
  await removeFiles((data ?? []) as string[]);
}

// ---------------------------------------------------------------------------
// Joining
// ---------------------------------------------------------------------------

export async function findEventByCode(code: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('find_event_by_code', { p_code: code });
  if (error) throw rpcError(error, 'Could not find event');
  const row = first(data as any);
  if (!row) return undefined;
  return {
    ...mapEvent({ ...row, host_id: '', created_at: new Date().toISOString() }),
    requiresPassword: Boolean(row.requires_password),
  } as EventRecord & { requiresPassword: boolean };
}

export async function listJoinParticipants(code: string, eventPassword?: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('list_event_participants', {
    p_code: code,
    p_event_password: eventPassword ?? null,
  });
  if (error) throw rpcError(error, 'Could not load participants');
  return ((data ?? []) as any[]).map(mapParticipant);
}

export async function guestJoin(input: {
  code: string;
  eventPassword?: string;
  participantId: string;
  participantPassword?: string;
}) {
  const supabase = requireSupabase();

  // Fresh anonymous session for guest identity
  await supabase.auth.signOut();
  const anon = await supabase.auth.signInAnonymously();
  if (anon.error) {
    throw rpcError(
      anon.error,
      'Anonymous sign-in is disabled. Enable it in Supabase → Authentication → Providers → Anonymous.'
    );
  }

  const { data, error } = await supabase.rpc('guest_join', {
    p_code: input.code,
    p_event_password: input.eventPassword ?? null,
    p_participant_id: input.participantId,
    p_participant_password: input.participantPassword ?? null,
  });
  if (error) {
    await supabase.auth.signOut();
    throw rpcError(error, 'Could not join event');
  }
  const row = first(data as any);
  if (!row?.event_id) {
    // No row means a password did not match
    await supabase.auth.signOut();
    throw new Error('Incorrect password');
  }
  return {
    eventId: row.event_id as string,
    participantId: row.participant_id as string,
    hostAccountId: (row.host_account_id as string | null) ?? undefined,
  };
}

export async function hostEnterEvent(eventId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('host_enter_event', { p_event_id: eventId });
  if (error) throw rpcError(error, 'Could not open event');
  const row = first(data as any);
  if (!row) throw new Error('Could not open event');
  return {
    eventId: row.event_id as string,
    participantId: row.participant_id as string,
    hostAccountId: row.host_account_id as string,
  };
}

/** Quiet heartbeat so hosts can see who has been active. */
export async function touchPresence() {
  try {
    await requireSupabase().rpc('touch_presence');
  } catch {
    // optional
  }
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

export async function listEventPeople(eventId: string): Promise<Participant[]> {
  const supabase = requireSupabase();
  const rpc = await supabase.rpc('list_event_people', { p_event_id: eventId });
  if (!rpc.error) {
    return ((rpc.data ?? []) as any[]).map(mapParticipant);
  }

  // Fallbacks for an older database, or a moment when the function is unavailable
  let table = await supabase.from('participants').select('*').eq('event_id', eventId).order('display_name');
  if (table.error) {
    table = await supabase
      .from('participants')
      .select(PEOPLE_COLUMNS)
      .eq('event_id', eventId)
      .order('display_name');
  }
  if (table.error) throw rpcError(rpc.error ?? table.error, 'Could not load people');
  return ((table.data ?? []) as any[]).map(mapParticipant);
}

export async function listEventPresence(eventId: string) {
  const supabase = requireSupabase();
  const rpc = await supabase.rpc('list_event_presence', { p_event_id: eventId });
  if (rpc.error) return [] as string[];
  return ((rpc.data ?? []) as { participant_id: string }[]).map((row) => row.participant_id);
}

export async function addParticipant(input: {
  eventId: string;
  displayName: string;
  password?: string;
  role?: ParticipantRole;
  group?: string;
}) {
  const supabase = requireSupabase();
  const base = {
    p_event_id: input.eventId,
    p_display_name: input.displayName,
    p_password: input.password ?? null,
    p_role: input.role ?? 'member',
  };
  let res = await supabase.rpc('add_participant', { ...base, p_group: input.group ?? null });
  if (res.error && isMissingSchema(res.error)) res = await supabase.rpc('add_participant', base);
  if (res.error) throw rpcError(res.error, 'Could not add participant');
  return mapParticipant(res.data);
}

/** Adds many guests at once from a pasted list. Returns how many were added. */
export async function bulkAddParticipants(eventId: string, names: string[], group?: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('bulk_add_participants', {
    p_event_id: eventId,
    p_names: names,
    p_group: group ?? null,
  });
  if (error) throw featureError(error, 'Could not add people');
  return (data as number) ?? 0;
}

export async function updateParticipantRole(participantId: string, role: ParticipantRole) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('update_participant_role', {
    p_participant_id: participantId,
    p_role: role,
  });
  if (error) throw rpcError(error, 'Could not update role');
}

export type ParticipantPatch = Partial<{
  displayName: string;
  avatarUri: string | null;
  groupName: string;
  about: string;
  phone: string;
  email: string;
  shareContact: boolean;
  dietary: string;
  medicalNotes: string;
  emergencyName: string;
  emergencyPhone: string;
  arrivalAt: string | null;
  departureAt: string | null;
  stayPlace: string;
  stayArea: string;
  stayRoom: string;
  stayNotes: string;
  hostNotes: string;
}>;

const PATCH_KEYS: Record<keyof ParticipantPatch, string> = {
  displayName: 'display_name',
  avatarUri: 'avatar_uri',
  groupName: 'group_name',
  about: 'about',
  phone: 'phone',
  email: 'email',
  shareContact: 'share_contact',
  dietary: 'dietary',
  medicalNotes: 'medical_notes',
  emergencyName: 'emergency_name',
  emergencyPhone: 'emergency_phone',
  arrivalAt: 'arrival_at',
  departureAt: 'departure_at',
  stayPlace: 'stay_place',
  stayArea: 'stay_area',
  stayRoom: 'stay_room',
  stayNotes: 'stay_notes',
  hostNotes: 'host_notes',
};

export async function updateParticipantProfile(participantId: string, patch: ParticipantPatch) {
  const supabase = requireSupabase();
  const payload: Record<string, unknown> = {};
  for (const key of Object.keys(patch) as (keyof ParticipantPatch)[]) {
    const value = patch[key];
    if (value === undefined) continue;
    payload[PATCH_KEYS[key]] = value === null ? '' : value;
  }
  const { error } = await supabase.rpc('update_participant_profile', {
    p_participant_id: participantId,
    p_patch: payload,
  });
  if (error) throw featureError(error, 'Could not save');
}

/** Uploads a profile photo for a person and returns its storage path. */
export async function uploadParticipantAvatar(eventId: string, participantId: string, file: PickedFile) {
  const path = newFilePath(eventId, `avatars/${participantId}`, file.name);
  await uploadFile(path, file);
  try {
    await updateParticipantProfile(participantId, { avatarUri: path });
  } catch (error) {
    await removeFiles([path]);
    throw error;
  }
  return path;
}

export async function setParticipantPassword(participantId: string, password: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('set_participant_password', {
    p_participant_id: participantId,
    p_password: password,
  });
  if (error) throw featureError(error, 'Could not save password');
}

export async function setCheckedIn(participantId: string, checkedIn: boolean) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('set_checked_in', {
    p_participant_id: participantId,
    p_checked_in: checkedIn,
  });
  if (error) throw featureError(error, 'Could not update check-in');
}

export async function removeParticipant(participantId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('remove_participant', {
    p_participant_id: participantId,
  });
  if (error) throw rpcError(error, 'Could not remove participant');
}

// ---------------------------------------------------------------------------
// Activities and bookings
// ---------------------------------------------------------------------------

export async function fetchActivities(eventId: string): Promise<Activity[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('event_id', eventId)
    .order('starts_at');
  if (error) throw rpcError(error, 'Could not load activities');
  return (data ?? []).map(mapActivity);
}

export async function fetchBookings(eventId: string): Promise<Booking[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('bookings')
    .select('*, activities!inner(event_id)')
    .eq('activities.event_id', eventId);
  if (error) throw rpcError(error, 'Could not load bookings');
  return (data ?? []).map(mapBooking);
}

export async function saveActivity(
  eventId: string,
  activityId: string | null,
  input: ActivityInput,
  options?: { notify?: boolean }
) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('save_activity', {
    p_event_id: eventId,
    p_activity_id: activityId,
    p_data: {
      title: input.title,
      description: input.description,
      location: input.location,
      starts_at: input.startsAt,
      ends_at: input.endsAt,
      capacity: input.capacity,
      category: input.category,
      meeting_point: input.meetingPoint,
      bring: input.bring,
      leader: input.leader,
      requires_booking: input.requiresBooking,
      notify: options?.notify ?? true,
    },
  });
  if (!error) return mapActivity(data);

  // Older database: creating still works through the original function
  if (isMissingSchema(error) && !activityId) {
    const legacy = await supabase.rpc('add_activity', {
      p_event_id: eventId,
      p_title: input.title,
      p_description: input.description,
      p_location: input.location,
      p_starts_at: input.startsAt,
      p_ends_at: input.endsAt,
      p_capacity: input.capacity,
    });
    if (legacy.error) throw rpcError(legacy.error, 'Could not add activity');
    return mapActivity(legacy.data);
  }
  throw featureError(error, 'Could not save activity');
}

export async function setActivityCancelled(activityId: string, cancelled: boolean) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('set_activity_cancelled', {
    p_activity_id: activityId,
    p_cancelled: cancelled,
  });
  if (error) throw featureError(error, 'Could not update activity');
  return mapActivity(data);
}

export async function deleteActivity(activityId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('delete_activity', { p_activity_id: activityId });
  if (error) throw featureError(error, 'Could not delete activity');
  await removeFiles((data ?? []) as string[]);
}

/** Returns 'confirmed', 'waitlist' or 'cancelled'. */
export async function toggleBooking(activityId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('toggle_booking', { p_activity_id: activityId });
  if (error) throw rpcError(error, 'Could not update booking');
  if (typeof data === 'string') return data as 'confirmed' | 'waitlist' | 'cancelled';
  return data ? 'confirmed' : 'cancelled';
}

/** Hosts/helpers add or remove someone from an activity. */
export async function setBooking(activityId: string, participantId: string, booked: boolean) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('set_booking', {
    p_activity_id: activityId,
    p_participant_id: participantId,
    p_booked: booked,
  });
  if (error) throw featureError(error, 'Could not update booking');
}

// ---------------------------------------------------------------------------
// Updates (announcements) and the guide
// ---------------------------------------------------------------------------

export async function fetchAnnouncements(eventId: string): Promise<Announcement[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('announcements')
    .select('*')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false });
  if (error) throw rpcError(error, 'Could not load updates');
  return (data ?? []).map(mapAnnouncement);
}

export async function saveAnnouncement(input: {
  eventId: string;
  announcementId?: string | null;
  title: string;
  body: string;
  pinned?: boolean;
}) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('save_announcement', {
    p_event_id: input.eventId,
    p_announcement_id: input.announcementId ?? null,
    p_title: input.title,
    p_body: input.body,
    p_pinned: Boolean(input.pinned),
  });
  if (!error) return mapAnnouncement(data);

  if (isMissingSchema(error) && !input.announcementId) {
    const legacy = await supabase.rpc('add_announcement', {
      p_event_id: input.eventId,
      p_title: input.title,
      p_body: input.body,
    });
    if (legacy.error) throw rpcError(legacy.error, 'Could not post update');
    return mapAnnouncement(legacy.data);
  }
  throw featureError(error, 'Could not post update');
}

export async function deleteAnnouncement(announcementId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('delete_announcement', {
    p_announcement_id: announcementId,
  });
  if (error) throw featureError(error, 'Could not delete update');
  await removeFiles((data ?? []) as string[]);
}

export async function fetchInfoCards(eventId: string): Promise<InfoCard[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('info_cards')
    .select('*')
    .eq('event_id', eventId)
    .order('sort_order')
    .order('created_at');
  if (error) return [];
  return (data ?? []).map(mapInfoCard);
}

/** Files on guide cards, updates and activities (chat files load with their conversation). */
export async function fetchEventAttachments(eventId: string): Promise<Attachment[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('attachments')
    .select('*')
    .eq('event_id', eventId)
    .neq('owner_type', 'message')
    .order('created_at');
  if (error) return [];
  return (data ?? []).map(mapAttachment);
}

export async function saveInfoCard(input: {
  eventId: string;
  cardId?: string | null;
  category: string;
  title: string;
  body: string;
  linkUrl: string;
  pinned: boolean;
}) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('save_info_card', {
    p_event_id: input.eventId,
    p_card_id: input.cardId ?? null,
    p_category: input.category,
    p_title: input.title,
    p_body: input.body,
    p_link_url: input.linkUrl,
    p_pinned: input.pinned,
  });
  if (error) throw featureError(error, 'Could not save card');
  return mapInfoCard(data);
}

export async function deleteInfoCard(cardId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('delete_info_card', { p_card_id: cardId });
  if (error) throw featureError(error, 'Could not delete card');
  await removeFiles((data ?? []) as string[]);
}

export async function moveInfoCard(cardId: string, direction: -1 | 1) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('move_info_card', { p_card_id: cardId, p_direction: direction });
  if (error) throw featureError(error, 'Could not move card');
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

const OWNER_FOLDER: Record<Exclude<AttachmentOwner, 'message'>, FileFolder> = {
  info_card: 'info',
  announcement: 'news',
  activity: 'activity',
};

/** Uploads a file and attaches it to a guide card, an update or an activity. */
export async function addAttachment(input: {
  eventId: string;
  ownerType: Exclude<AttachmentOwner, 'message'>;
  ownerId: string;
  file: PickedFile;
}) {
  const supabase = requireSupabase();
  const path = newFilePath(input.eventId, OWNER_FOLDER[input.ownerType], input.file.name);
  await uploadFile(path, input.file);
  const { data, error } = await supabase.rpc('add_attachment', {
    p_owner_type: input.ownerType,
    p_owner_id: input.ownerId,
    p_path: path,
    p_name: input.file.name,
    p_mime_type: input.file.mimeType,
    p_size_bytes: input.file.size ?? 0,
  });
  if (error) {
    await removeFiles([path]);
    throw featureError(error, 'Could not attach file');
  }
  return mapAttachment(data);
}

export async function deleteAttachment(attachmentId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('delete_attachment', { p_attachment_id: attachmentId });
  if (error) throw featureError(error, 'Could not remove file');
  await removeFiles([data as string]);
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

export async function fetchConversations(eventId: string): Promise<Conversation[]> {
  const supabase = requireSupabase();
  const rpc = await supabase.rpc('list_my_conversations', { p_event_id: eventId });
  if (!rpc.error) return ((rpc.data ?? []) as any[]).map(mapConversationSummary);
  if (!isMissingSchema(rpc.error)) throw rpcError(rpc.error, 'Could not load chats');

  // Older database: build the same summary from the tables (recent messages only)
  const [convRes, linkRes] = await Promise.all([
    supabase.from('conversations').select('*').eq('event_id', eventId),
    supabase.from('guest_links').select('participant_id').maybeSingle(),
  ]);
  if (convRes.error) throw rpcError(convRes.error, 'Could not load chats');
  const me = linkRes.data?.participant_id as string | undefined;
  const ids = (convRes.data ?? []).map((c) => c.id as string);
  if (!ids.length) return [];

  const [membersRes, messagesRes] = await Promise.all([
    supabase.from('conversation_members').select('*').in('conversation_id', ids),
    supabase
      .from('messages')
      .select('*')
      .in('conversation_id', ids)
      .order('created_at', { ascending: false })
      .limit(400),
  ]);

  const members = new Map<string, string[]>();
  const readAt = new Map<string, string | null>();
  for (const row of membersRes.data ?? []) {
    members.set(row.conversation_id, [...(members.get(row.conversation_id) ?? []), row.participant_id]);
    if (me && row.participant_id === me) readAt.set(row.conversation_id, row.last_read_at ?? null);
  }
  const last = new Map<string, LastMessage>();
  const unread = new Map<string, number>();
  for (const row of messagesRes.data ?? []) {
    if (!last.has(row.conversation_id)) {
      last.set(row.conversation_id, {
        id: row.id,
        body: row.body ?? '',
        createdAt: row.created_at,
        senderParticipantId: row.sender_participant_id,
        deleted: false,
        fileCount: 0,
      });
    }
    const seen = readAt.get(row.conversation_id);
    if (row.sender_participant_id !== me && (!seen || row.created_at > seen)) {
      unread.set(row.conversation_id, (unread.get(row.conversation_id) ?? 0) + 1);
    }
  }
  const mainId = (convRes.data ?? [])
    .filter((c) => c.is_group && !c.title)
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0]?.id;

  return (convRes.data ?? [])
    .filter((row) => !me || (members.get(row.id) ?? []).includes(me))
    .map((row) =>
      mapConversation(
        { ...row, is_main: row.id === mainId },
        members.get(row.id) ?? [],
        readAt.get(row.id) ?? null,
        last.get(row.id) ?? null,
        unread.get(row.id) ?? 0
      )
    );
}

export type MessagePage = {
  messages: Message[];
  attachments: Attachment[];
  /** False when there is nothing older to load. */
  hasMore: boolean;
};

export async function fetchMessageAttachments(messageIds: string[]): Promise<Attachment[]> {
  if (!messageIds.length) return [];
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('attachments')
    .select('*')
    .eq('owner_type', 'message')
    .in('owner_id', messageIds);
  if (error) return [];
  return (data ?? []).map(mapAttachment);
}

/** One page of a conversation, newest last. Pass `before` to load earlier messages. */
export async function fetchMessages(
  conversationId: string,
  options?: { before?: string; limit?: number }
): Promise<MessagePage> {
  const supabase = requireSupabase();
  const limit = options?.limit ?? 40;
  let query = supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (options?.before) query = query.lt('created_at', options.before);
  const { data, error } = await query;
  if (error) throw rpcError(error, 'Could not load messages');
  const messages = (data ?? []).map(mapMessage).reverse();
  const attachments = await fetchMessageAttachments(messages.map((m) => m.id));
  return { messages, attachments, hasMore: (data ?? []).length === limit };
}

export async function ensureGroupConversation(eventId: string) {
  if (!eventId) throw new Error('Missing event id');
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('open_group_chat', { event_id: eventId });
  if (error) throw rpcError(error, 'Could not open chat');
  return data as string;
}

export async function sendMessage(
  conversationId: string,
  body: string,
  options?: { eventId: string; files: PickedFile[] }
): Promise<{ message: Message; attachments: Attachment[] }> {
  const supabase = requireSupabase();
  const files = options?.files ?? [];

  if (!files.length) {
    const { data, error } = await supabase.rpc('send_message', {
      p_conversation_id: conversationId,
      p_body: body,
    });
    if (error) throw rpcError(error, 'Could not send message');
    return { message: mapMessage(data), attachments: [] };
  }

  const uploaded: { path: string; name: string; mime_type: string; size_bytes: number }[] = [];
  try {
    for (const file of files) {
      const path = newFilePath(options!.eventId, `chat/${conversationId}`, file.name);
      await uploadFile(path, file);
      uploaded.push({ path, name: file.name, mime_type: file.mimeType, size_bytes: file.size ?? 0 });
    }
    const { data, error } = await supabase.rpc('send_message', {
      p_conversation_id: conversationId,
      p_body: body,
      p_attachments: uploaded,
    });
    if (error) throw featureError(error, 'Could not send message');
    const message = mapMessage(data);
    return { message, attachments: await fetchMessageAttachments([message.id]) };
  } catch (error) {
    await removeFiles(uploaded.map((u) => u.path));
    throw error;
  }
}

export async function deleteMessage(messageId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('delete_message', { p_message_id: messageId });
  if (error) throw featureError(error, 'Could not delete message');
  await removeFiles((data ?? []) as string[]);
}

export async function fetchInvites(eventId: string): Promise<ChatInvite[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.from('chat_invites').select('*').eq('event_id', eventId);
  if (error) return [];
  return (data ?? []).map(mapInvite);
}

export async function sendChatInvite(toParticipantId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('send_chat_invite', {
    p_to_participant_id: toParticipantId,
  });
  if (error) throw rpcError(error, 'Could not send invite');
}

export async function sendChatInviteByCode(chatId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('send_chat_invite_by_code', {
    p_chat_id: chatId,
  });
  if (error) throw rpcError(error, 'Could not send invite');
}

export async function respondToInvite(inviteId: string, accept: boolean) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('respond_to_invite', {
    p_invite_id: inviteId,
    p_accept: accept,
  });
  if (error) throw rpcError(error, 'Could not respond to invite');
}

export async function getOrCreateDirectConversation(otherParticipantId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('open_direct_chat', {
    p_other_participant_id: otherParticipantId,
  });
  if (error) throw rpcError(error, 'Could not open chat');
  return data as string;
}

export async function createGroupChat(title: string, memberIds: string[]) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('create_group_chat', {
    p_title: title,
    p_member_ids: memberIds,
  });
  if (error) throw rpcError(error, 'Could not create group');
  return data as string;
}

export async function updateGroupChat(conversationId: string, title: string, memberIds: string[] | null) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('update_group_chat', {
    p_conversation_id: conversationId,
    p_title: title,
    p_member_ids: memberIds,
  });
  if (error) throw featureError(error, 'Could not update group');
}

export async function deleteGroupChat(conversationId: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('delete_group_chat', {
    p_conversation_id: conversationId,
  });
  if (error) throw featureError(error, 'Could not delete group');
  await removeFiles((data ?? []) as string[]);
}

export async function markConversationRead(conversationId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('mark_conversation_read', {
    p_conversation_id: conversationId,
  });
  if (error) throw rpcError(error, 'Could not mark read');
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function fetchNotifications(eventId: string): Promise<AppNotification[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return [];
  return (data ?? []).map(mapNotification);
}

export async function markNotificationRead(notificationId: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('mark_notification_read', {
    p_notification_id: notificationId,
  });
  if (error) throw rpcError(error, 'Could not mark notification');
}

export async function markAllNotificationsRead() {
  const supabase = requireSupabase();
  const { error } = await supabase.rpc('mark_all_notifications_read');
  if (error) throw featureError(error, 'Could not mark notifications');
}

// ---------------------------------------------------------------------------
// Snapshots
// ---------------------------------------------------------------------------

export type AccountSnapshot = {
  account: MembershipAccount | null;
  tenant: Tenant | null;
  planUsage: PlanUsage | null;
  events: EventRecord[];
  eventCounts: Record<string, number>;
};

/** Everything the host's "Your events" screen needs, without loading every roster. */
export async function loadAccountSnapshot(accountId: string): Promise<AccountSnapshot> {
  const [profile, events, eventCounts, planUsage] = await Promise.all([
    fetchProfile(accountId),
    fetchHostedEvents(accountId),
    fetchEventCounts(),
    fetchPlanUsage(),
  ]);

  let tenant: Tenant | null = null;
  if (profile?.tenantId) tenant = await fetchTenant(profile.tenantId).catch(() => null);
  if (!tenant && profile) tenant = await ensureTenantForUser(accountId);

  return {
    account: profile && tenant && !profile.tenantId ? { ...profile, tenantId: tenant.id } : profile,
    tenant,
    planUsage,
    events,
    eventCounts,
  };
}

export type EventSnapshot = {
  event: EventRecord | null;
  participants: Participant[];
  activities: Activity[];
  bookings: Booking[];
  announcements: Announcement[];
  infoCards: InfoCard[];
  attachments: Attachment[];
  conversations: Conversation[];
  invites: ChatInvite[];
  notifications: AppNotification[];
};

const orEmpty = <T,>(promise: Promise<T[]>, label: string): Promise<T[]> =>
  promise.catch((error) => {
    console.warn(`${label} load failed`, error);
    return [] as T[];
  });

/** Everything for one event, loaded in parallel. Chat messages load per conversation. */
export async function loadEventSnapshot(eventId: string): Promise<EventSnapshot> {
  const [
    event,
    participants,
    activities,
    bookings,
    announcements,
    infoCards,
    attachments,
    conversations,
    invites,
    notifications,
  ] = await Promise.all([
    fetchEvent(eventId),
    orEmpty(listEventPeople(eventId), 'People'),
    orEmpty(fetchActivities(eventId), 'Activities'),
    orEmpty(fetchBookings(eventId), 'Bookings'),
    orEmpty(fetchAnnouncements(eventId), 'Updates'),
    fetchInfoCards(eventId),
    fetchEventAttachments(eventId),
    orEmpty(fetchConversations(eventId), 'Chats'),
    fetchInvites(eventId),
    fetchNotifications(eventId),
  ]);
  return {
    event,
    participants,
    activities,
    bookings,
    announcements,
    infoCards,
    attachments,
    conversations,
    invites,
    notifications,
  };
}

// ---------------------------------------------------------------------------
// Sample event
// ---------------------------------------------------------------------------

const CATEGORY_HINTS: [RegExp, string][] = [
  [/breakfast|lunch|dinner|bbq|meal|snack|brunch|cook/i, 'food'],
  [/kayak|swim|lake|canoe|raft|paddle/i, 'water'],
  [/hike|trail|walk|climb|summit|nature|stargaz|tour/i, 'outdoor'],
  [/campfire|music|song|guitar|talent|karaoke/i, 'music'],
  [/yoga|stretch|meditat/i, 'wellness'],
  [/game|volley|football|sport|olympic|tournament|archery/i, 'sport'],
  [/workshop|craft|class|brief|lesson/i, 'workshop'],
  [/check-in|welcome|circle|farewell|party|free time/i, 'social'],
  [/bus|depart|arriv|transfer/i, 'travel'],
];

function guessCategory(title: string) {
  return CATEGORY_HINTS.find(([pattern]) => pattern.test(title))?.[1] ?? 'general';
}

/** Creates (or refreshes) a ready-made camping event so hosts can explore the app. */
export async function seedDemoForCurrentHost(hostId: string) {
  const supabase = requireSupabase();
  const { start, end } = campingWindow();

  const existing = (await fetchHostedEvents(hostId)).find((e) => e.name === CAMPING_EVENT.name);
  const event = existing
    ? await updateEventSettings({
        eventId: existing.id,
        name: CAMPING_EVENT.name,
        description: CAMPING_EVENT.description,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        chatMode: 'open',
        clearPassword: true,
      })
    : await createEvent({
        name: CAMPING_EVENT.name,
        description: CAMPING_EVENT.description,
        chatMode: 'open',
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
      });

  const people: { name: string; role: ParticipantRole; password?: string; group: string }[] = [
    { name: 'Alex Rivera', role: 'host', password: 'alex123', group: 'Staff' },
    { name: 'Jordan Lee', role: 'organizer', password: 'jordan123', group: 'Staff' },
    { name: 'Sam Patel', role: 'member', password: 'sam123', group: 'Blue tent' },
    { name: 'Casey Kim', role: 'member', group: 'Blue tent' },
  ];
  const names = new Set((await listEventPeople(event.id)).map((p) => p.displayName.toLowerCase()));
  for (const person of people) {
    if (names.has(person.name.toLowerCase())) continue;
    await addParticipant({
      eventId: event.id,
      displayName: person.name,
      role: person.role,
      password: person.password,
      group: person.group,
    });
  }

  // Replace the schedule so re-running the sample stays clean
  await supabase.rpc('clear_event_activities', { p_event_id: event.id });
  for (const item of CAMPING_ACTIVITIES) {
    const category = guessCategory(item.title);
    await saveActivity(
      event.id,
      null,
      {
        title: item.title,
        description: item.description,
        location: item.location,
        startsAt: atCampDay(start, item.dayOffset, item.startHour, item.startMinute).toISOString(),
        endsAt: atCampDay(start, item.dayOffset, item.endHour, item.endMinute).toISOString(),
        capacity: category === 'food' ? null : item.capacity,
        category,
        meetingPoint: '',
        bring: '',
        leader: '',
        requiresBooking: category !== 'food',
      },
      { notify: false }
    );
  }

  if (!existing) {
    await saveAnnouncement({
      eventId: event.id,
      title: 'Welcome to Mountain Trail Camping',
      body: 'Open Calendar to book kayak, hikes and campfires. Dinner is at 18:30 in the dining hall every evening.',
      pinned: true,
    });
    const cards = [
      { category: 'wifi', title: 'Wi-Fi', body: 'Network: TrailCamp\nPassword: pinecones' },
      { category: 'packing', title: 'What to bring', body: 'Sleeping bag, torch, rain jacket, swimwear, refillable bottle.' },
      { category: 'safety', title: 'Safety', body: 'First aid is at the main cabin. Tell a host before leaving the camp area.' },
    ];
    for (const card of cards) {
      try {
        await saveInfoCard({ eventId: event.id, ...card, linkUrl: '', pinned: false });
      } catch {
        break; // guide cards need the latest database update
      }
    }
  }

  return { code: event.code, eventPassword: '', eventId: event.id };
}
