import type {
  Activity,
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
  TenantPlan,
} from './types';

export function mapTenant(row: any): Tenant {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    ownerUserId: row.owner_user_id,
    plan: (row.plan ?? 'free') as TenantPlan,
    createdAt: row.created_at,
  };
}

export function mapPlanUsage(row: any): PlanUsage {
  return {
    plan: (row.plan ?? 'free') as TenantPlan,
    maxEvents: row.max_events ?? null,
    maxPeoplePerEvent: row.max_people_per_event ?? null,
    maxStorageMb: row.max_storage_mb ?? null,
    maxFileMb: row.max_file_mb ?? 10,
    eventsUsed: row.events_used ?? 0,
  };
}

export function mapProfile(row: any): MembershipAccount {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: '',
    avatarUri: row.avatar_uri ?? null,
    tenantId: row.tenant_id ?? null,
    createdAt: row.created_at,
  };
}

export function mapEvent(row: any): EventRecord {
  const hasPassword = Boolean(row.password_hash) || Boolean(row.has_password) || Boolean(row.requires_password);
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description ?? '',
    hostId: row.host_id,
    tenantId: row.tenant_id ?? null,
    passwordHash: hasPassword ? 'set' : null,
    chatMode: (row.chat_mode ?? 'open') as ChatMode,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    venueName: row.venue_name ?? '',
    address: row.address ?? '',
    mapUrl: row.map_url ?? '',
    infoBody: row.info_body ?? '',
    contactName: row.contact_name ?? '',
    contactPhone: row.contact_phone ?? '',
    coverPath: row.cover_path ?? '',
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

export function mapParticipant(row: any): Participant {
  const hasPassword = Boolean(row.password_hash) || Boolean(row.has_password) || Boolean(row.requires_password);
  return {
    id: row.id,
    eventId: row.event_id,
    displayName: row.display_name,
    passwordHash: hasPassword ? 'set' : null,
    chatId: row.chat_id ?? '',
    role: (row.role ?? 'member') as ParticipantRole,
    avatarUri: row.avatar_uri ?? null,
    groupName: row.group_name ?? '',
    about: row.about ?? '',
    stayPlace: row.stay_place ?? '',
    stayArea: row.stay_area ?? '',
    stayRoom: row.stay_room ?? '',
    stayNotes: row.stay_notes ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    shareContact: Boolean(row.share_contact),
    dietary: row.dietary ?? '',
    medicalNotes: row.medical_notes ?? '',
    emergencyName: row.emergency_name ?? '',
    emergencyPhone: row.emergency_phone ?? '',
    arrivalAt: row.arrival_at ?? null,
    departureAt: row.departure_at ?? null,
    hostNotes: row.host_notes ?? '',
    checkedInAt: row.checked_in_at ?? null,
    joined: typeof row.joined === 'boolean' ? row.joined : null,
    lastSeenAt: row.last_seen_at ?? null,
    privateVisible: Boolean(row.is_private_visible),
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

export function mapActivity(row: any): Activity {
  return {
    id: row.id,
    eventId: row.event_id,
    title: row.title,
    description: row.description ?? '',
    location: row.location ?? '',
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    capacity: row.capacity ?? null,
    category: row.category ?? 'general',
    meetingPoint: row.meeting_point ?? '',
    bring: row.bring ?? '',
    leader: row.leader ?? '',
    requiresBooking: row.requires_booking ?? true,
    cancelledAt: row.cancelled_at ?? null,
    createdAt: row.created_at,
  };
}

export function mapBooking(row: any): Booking {
  return {
    id: row.id,
    activityId: row.activity_id,
    participantId: row.participant_id,
    status: row.status === 'waitlist' ? 'waitlist' : 'confirmed',
    createdAt: row.created_at,
  };
}

export function mapAnnouncement(row: any): Announcement {
  return {
    id: row.id,
    eventId: row.event_id,
    title: row.title,
    body: row.body ?? '',
    pinned: Boolean(row.pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? null,
    createdByHostId: row.created_by_host_id,
  };
}

export function mapInfoCard(row: any): InfoCard {
  return {
    id: row.id,
    eventId: row.event_id,
    category: row.category ?? 'general',
    title: row.title,
    body: row.body ?? '',
    linkUrl: row.link_url ?? '',
    pinned: Boolean(row.pinned),
    sortOrder: row.sort_order ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? null,
  };
}

export function mapAttachment(row: any): Attachment {
  return {
    id: row.id,
    eventId: row.event_id,
    ownerType: row.owner_type as AttachmentOwner,
    ownerId: row.owner_id,
    conversationId: row.conversation_id ?? null,
    path: row.path,
    name: row.name ?? 'file',
    mimeType: row.mime_type ?? 'application/octet-stream',
    sizeBytes: Number(row.size_bytes ?? 0),
    createdAt: row.created_at,
  };
}

export function mapConversation(
  row: any,
  participantIds: string[] = [],
  myLastReadAt: string | null = null,
  lastMessage: LastMessage | null = null,
  unreadCount = 0
): Conversation {
  return {
    id: row.id,
    eventId: row.event_id,
    isGroup: Boolean(row.is_group),
    isMain: Boolean(row.is_main),
    title: row.title ?? null,
    createdByParticipantId: row.created_by_participant_id ?? null,
    participantIds,
    myLastReadAt,
    lastMessage,
    unreadCount,
    createdAt: row.created_at,
  };
}

/** Row from the list_my_conversations() function. */
export function mapConversationSummary(row: any): Conversation {
  const last: LastMessage | null = row.last_message_id
    ? {
        id: row.last_message_id,
        body: row.last_message_body ?? '',
        createdAt: row.last_message_at,
        senderParticipantId: row.last_message_sender_id,
        deleted: Boolean(row.last_message_deleted),
        fileCount: row.last_message_files ?? 0,
      }
    : null;
  return mapConversation(row, row.member_ids ?? [], row.my_last_read_at ?? null, last, row.unread_count ?? 0);
}

export function mapNotification(row: any): AppNotification {
  return {
    id: row.id,
    eventId: row.event_id,
    participantId: row.participant_id,
    kind: row.kind,
    title: row.title,
    body: row.body ?? '',
    refId: row.ref_id ?? null,
    readAt: row.read_at ?? null,
    createdAt: row.created_at,
  };
}

export function mapInvite(row: any): ChatInvite {
  return {
    id: row.id,
    eventId: row.event_id,
    fromParticipantId: row.from_participant_id,
    toParticipantId: row.to_participant_id,
    status: row.status,
    createdAt: row.created_at,
  };
}

export function mapMessage(row: any): Message {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderParticipantId: row.sender_participant_id,
    body: row.body ?? '',
    deletedAt: row.deleted_at ?? null,
    createdAt: row.created_at,
  };
}

export function rpcError(error: { message?: string } | null, fallback: string) {
  const message = error?.message ?? fallback;
  return new Error(message.replace(/^.*error:\s*/i, '').split('\n')[0]);
}

/** True when the database is missing something the new app version needs. */
export function isMissingSchema(error: { message?: string; code?: string } | null | undefined) {
  if (!error) return false;
  if (error.code === 'PGRST202' || error.code === 'PGRST204' || error.code === 'PGRST205') return true;
  if (error.code === '42883' || error.code === '42703' || error.code === '42P01') return true;
  return /schema cache|does not exist|could not find the (function|table)/i.test(error.message ?? '');
}

export const UPGRADE_HINT = 'This needs the latest database update. Run supabase/upgrade_v2.sql in Supabase.';
