export type ChatMode = 'open' | 'private' | 'off';

export type ParticipantRole = 'admin' | 'host' | 'organizer' | 'member';

export type TenantPlan = 'free' | 'pro' | 'enterprise';

export type Tenant = {
  id: string;
  name: string;
  slug: string;
  ownerUserId: string;
  plan: TenantPlan;
  createdAt: string;
};

/** What the host's membership plan allows, and how much is used. Null limit = unlimited. */
export type PlanUsage = {
  plan: TenantPlan;
  maxEvents: number | null;
  maxPeoplePerEvent: number | null;
  maxStorageMb: number | null;
  maxFileMb: number;
  eventsUsed: number;
};

export type MembershipAccount = {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  avatarUri: string | null;
  tenantId: string | null;
  createdAt: string;
};

export type EventRecord = {
  id: string;
  code: string;
  name: string;
  description: string;
  hostId: string;
  tenantId: string | null;
  /** 'set' when the event has a join password. The real hash never leaves the server. */
  passwordHash: string | null;
  chatMode: ChatMode;
  startsAt: string;
  endsAt: string;
  venueName: string;
  address: string;
  mapUrl: string;
  infoBody: string;
  contactName: string;
  contactPhone: string;
  /** Storage path of the cover image, or ''. */
  coverPath: string;
  createdAt: string;
};

export type Participant = {
  id: string;
  eventId: string;
  displayName: string;
  /** 'set' when the person has a join password. */
  passwordHash: string | null;
  chatId: string;
  role: ParticipantRole;
  /** Storage path (or legacy URL) of the profile photo. */
  avatarUri: string | null;
  groupName: string;
  about: string;
  // The fields below are only filled for hosts/helpers and for the person themselves.
  stayPlace: string;
  stayArea: string;
  stayRoom: string;
  stayNotes: string;
  phone: string;
  email: string;
  shareContact: boolean;
  dietary: string;
  medicalNotes: string;
  emergencyName: string;
  emergencyPhone: string;
  arrivalAt: string | null;
  departureAt: string | null;
  /** Hosts/helpers only. */
  hostNotes: string;
  checkedInAt: string | null;
  /** Has opened the event at least once. Null when unknown (older database). */
  joined: boolean | null;
  lastSeenAt: string | null;
  /** True when the private fields above were returned for this person. */
  privateVisible: boolean;
  createdAt: string;
};

export type ActivityCategory =
  | 'general'
  | 'food'
  | 'outdoor'
  | 'water'
  | 'sport'
  | 'workshop'
  | 'social'
  | 'music'
  | 'travel'
  | 'wellness';

export type Activity = {
  id: string;
  eventId: string;
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string;
  capacity: number | null;
  category: ActivityCategory | string;
  meetingPoint: string;
  bring: string;
  leader: string;
  /** False for open items like meals: everyone is welcome, no booking. */
  requiresBooking: boolean;
  cancelledAt: string | null;
  createdAt: string;
};

export type ActivityInput = {
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string;
  capacity: number | null;
  category: string;
  meetingPoint: string;
  bring: string;
  leader: string;
  requiresBooking: boolean;
};

export type BookingStatus = 'confirmed' | 'waitlist';

export type Booking = {
  id: string;
  activityId: string;
  participantId: string;
  status: BookingStatus;
  createdAt: string;
};

export type Announcement = {
  id: string;
  eventId: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string | null;
  createdByHostId: string;
};

export type InfoCategory =
  | 'general'
  | 'schedule'
  | 'venue'
  | 'transport'
  | 'food'
  | 'stay'
  | 'packing'
  | 'rules'
  | 'safety'
  | 'wifi'
  | 'contacts'
  | 'documents';

/** A card in the event guide (Wi-Fi, transport, rules, what to bring, ...). */
export type InfoCard = {
  id: string;
  eventId: string;
  category: InfoCategory | string;
  title: string;
  body: string;
  linkUrl: string;
  pinned: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string | null;
};

export type AttachmentOwner = 'info_card' | 'announcement' | 'activity' | 'message';

export type Attachment = {
  id: string;
  eventId: string;
  ownerType: AttachmentOwner;
  ownerId: string;
  conversationId: string | null;
  /** Path inside the private "event-files" storage bucket. */
  path: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

export type LastMessage = {
  id: string;
  body: string;
  createdAt: string;
  senderParticipantId: string;
  deleted: boolean;
  fileCount: number;
};

export type Conversation = {
  id: string;
  eventId: string;
  isGroup: boolean;
  /** The event-wide "Everyone" chat. */
  isMain: boolean;
  title: string | null;
  createdByParticipantId: string | null;
  participantIds: string[];
  myLastReadAt: string | null;
  lastMessage: LastMessage | null;
  unreadCount: number;
  createdAt: string;
};

export type AppNotification = {
  id: string;
  eventId: string;
  participantId: string;
  kind:
    | 'message'
    | 'invite'
    | 'group_add'
    | 'news'
    | 'activity'
    | 'activity_update'
    | 'activity_cancelled'
    | 'booking'
    | string;
  title: string;
  body: string;
  refId: string | null;
  readAt: string | null;
  createdAt: string;
};

export type ChatInvite = {
  id: string;
  eventId: string;
  fromParticipantId: string;
  toParticipantId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
};

export type Message = {
  id: string;
  conversationId: string;
  senderParticipantId: string;
  body: string;
  deletedAt: string | null;
  createdAt: string;
};

export type MemberSession = {
  kind: 'member';
  accountId: string;
};

export type GuestSession = {
  kind: 'guest';
  eventId: string;
  participantId: string;
  /** Present when a membership host opens their own event */
  hostAccountId?: string;
};

export type Session = MemberSession | GuestSession;

export type AppData = {
  accounts: MembershipAccount[];
  tenants: Tenant[];
  planUsage: PlanUsage | null;
  events: EventRecord[];
  participants: Participant[];
  activities: Activity[];
  bookings: Booking[];
  announcements: Announcement[];
  infoCards: InfoCard[];
  /** Files on guide cards, updates and activities. Chat files load with their conversation. */
  attachments: Attachment[];
  conversations: Conversation[];
  invites: ChatInvite[];
  notifications: AppNotification[];
};
