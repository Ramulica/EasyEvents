import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import * as api from '@/lib/api';
import type { PickedFile } from '@/lib/files';
import type { GuestImportRow } from '@/lib/guestImport';
import { mapBooking } from '@/lib/mappers';
import { stickGuestSession } from '@/lib/sessionSticky';
import { emptyData, loadSession, saveSession } from '@/lib/storage';
import { isSupabaseConfigured, requireSupabase } from '@/lib/supabase';
import type {
  Activity,
  ActivityInput,
  Announcement,
  AppData,
  Attachment,
  AttachmentOwner,
  Booking,
  ChatMode,
  EventRecord,
  InfoCard,
  MembershipAccount,
  Participant,
  ParticipantRole,
  PlanUsage,
  Session,
  Tenant,
} from '@/lib/types';

/** Parts of an event that can be reloaded on their own (cheaper than a full refresh). */
export type DataSlice =
  | 'event'
  | 'people'
  | 'activities'
  | 'bookings'
  | 'announcements'
  | 'guide'
  | 'conversations'
  | 'invites'
  | 'notifications';

type AppContextValue = {
  ready: boolean;
  configured: boolean;
  data: AppData;
  session: Session | null;
  currentAccount: MembershipAccount | null;
  currentTenant: Tenant | null;
  planUsage: PlanUsage | null;
  currentParticipant: Participant | null;
  currentEvent: EventRecord | null;
  /** Owner or host: can change settings and people. */
  canManageCurrentEvent: boolean;
  /** Owner, host or helper: can add activities, updates and guide cards. */
  canOrganizeCurrentEvent: boolean;
  /** The account that created the event. */
  isOwnerOfCurrentEvent: boolean;
  refresh: () => Promise<void>;
  reload: (slices: DataSlice[]) => Promise<void>;

  signUpMember: (input: { name: string; email: string; password: string }) => Promise<void>;
  signInMember: (input: { email: string; password: string }) => Promise<void>;
  signOut: () => Promise<void>;
  leaveEvent: () => Promise<'member' | 'welcome'>;
  updateProfile: (input: { name?: string; avatarUri?: string | null }) => Promise<void>;
  loadDemo: () => Promise<{ code: string; eventPassword: string }>;

  createEvent: (input: {
    name: string;
    description: string;
    password?: string;
    chatMode: ChatMode;
    startsAt: string;
    endsAt: string;
  }) => Promise<EventRecord>;
  updateEventSettings: (input: {
    eventId: string;
    name: string;
    description: string;
    startsAt: string;
    endsAt: string;
    chatMode: ChatMode;
    password?: string;
    clearPassword?: boolean;
  }) => Promise<void>;
  updateEventDetails: (eventId: string, patch: api.EventDetailsPatch) => Promise<void>;
  setEventCover: (eventId: string, file: PickedFile | null) => Promise<void>;
  setChatMode: (eventId: string, chatMode: ChatMode) => Promise<void>;
  deleteEvent: (eventId: string) => Promise<void>;

  findEventByCode: (code: string) => Promise<(EventRecord & { requiresPassword?: boolean }) | undefined>;
  listJoinParticipants: (code: string, eventPassword?: string) => Promise<Participant[]>;
  joinAsGuest: (input: {
    code: string;
    eventPassword?: string;
    participantId: string;
    participantPassword?: string;
  }) => Promise<{ eventId: string }>;
  enterEventAsHost: (eventId: string) => Promise<void>;

  addParticipant: (input: {
    eventId: string;
    displayName: string;
    password?: string;
    role?: ParticipantRole;
    group?: string;
  }) => Promise<Participant>;
  bulkAddParticipants: (eventId: string, names: string[], group?: string) => Promise<number>;
  applyGuestImport: (eventId: string, rows: GuestImportRow[]) => Promise<{ added: number; updated: number }>;
  updateParticipantRole: (participantId: string, role: ParticipantRole) => Promise<void>;
  updateParticipantProfile: (participantId: string, patch: api.ParticipantPatch) => Promise<void>;
  uploadParticipantAvatar: (participantId: string, file: PickedFile) => Promise<void>;
  setParticipantPassword: (participantId: string, password: string) => Promise<void>;
  setCheckedIn: (participantId: string, checkedIn: boolean) => Promise<void>;
  removeParticipant: (participantId: string) => Promise<void>;
  reloadEventPeople: (eventId: string) => Promise<void>;

  saveActivity: (
    eventId: string,
    activityId: string | null,
    input: ActivityInput,
    options?: { notify?: boolean; skipReload?: boolean }
  ) => Promise<Activity>;
  setActivityCancelled: (activityId: string, cancelled: boolean) => Promise<void>;
  deleteActivity: (activityId: string) => Promise<void>;
  toggleBooking: (activityId: string) => Promise<'confirmed' | 'waitlist' | 'cancelled'>;
  setBooking: (activityId: string, participantId: string, booked: boolean) => Promise<void>;

  saveAnnouncement: (input: {
    eventId: string;
    announcementId?: string | null;
    title: string;
    body: string;
    pinned?: boolean;
  }) => Promise<Announcement>;
  deleteAnnouncement: (announcementId: string) => Promise<void>;
  saveInfoCard: (input: {
    eventId: string;
    cardId?: string | null;
    category: string;
    title: string;
    body: string;
    linkUrl: string;
    pinned: boolean;
  }) => Promise<InfoCard>;
  deleteInfoCard: (cardId: string) => Promise<void>;
  moveInfoCard: (cardId: string, direction: -1 | 1) => Promise<void>;
  addAttachment: (input: {
    eventId: string;
    ownerType: Exclude<AttachmentOwner, 'message'>;
    ownerId: string;
    file: PickedFile;
  }) => Promise<void>;
  deleteAttachment: (attachmentId: string) => Promise<void>;

  ensureGroupConversation: (eventId: string) => Promise<string>;
  sendChatInvite: (toParticipantId: string) => Promise<void>;
  sendChatInviteByCode: (chatId: string) => Promise<void>;
  respondToInvite: (inviteId: string, accept: boolean) => Promise<void>;
  getOrCreateDirectConversation: (otherParticipantId: string) => Promise<string>;
  createGroupChat: (title: string, memberIds: string[]) => Promise<string>;
  updateGroupChat: (conversationId: string, title: string, memberIds: string[] | null) => Promise<void>;
  deleteGroupChat: (conversationId: string) => Promise<void>;
  markConversationRead: (conversationId: string) => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  bookingsForActivity: (activityId: string) => Booking[];
  participantsForEvent: (eventId: string) => Participant[];
  activitiesForEvent: (eventId: string) => Activity[];
  announcementsForEvent: (eventId: string) => Announcement[];
  infoCardsForEvent: (eventId: string) => InfoCard[];
  attachmentsFor: (ownerType: AttachmentOwner, ownerId: string) => Attachment[];
  eventsForHost: (hostId: string) => EventRecord[];
  eventPeopleCount: (eventId: string) => number;
  unreadMessageCount: number;
  unreadInviteCount: number;
  unreadNotificationCount: number;
  conversationUnreadCount: (conversationId: string) => number;
};

const AppContext = createContext<AppContextValue | null>(null);

async function resolveSession(previous: Session | null): Promise<Session | null> {
  if (!isSupabaseConfigured) return null;
  const supabase = requireSupabase();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) {
    await saveSession(null);
    return null;
  }

  const { data: link, error: linkError } = await supabase
    .from('guest_links')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (link) {
    const guest: Session = {
      kind: 'guest',
      eventId: link.event_id,
      participantId: link.participant_id,
      hostAccountId: user.is_anonymous ? undefined : user.id,
    };
    await saveSession(guest);
    return guest;
  }

  const cached = previous?.kind === 'guest' ? previous : await loadSession();

  // Link query flaked — keep the in-event session
  if (linkError && cached?.kind === 'guest') {
    return cached;
  }

  // Host still inside an event but guest_link row missing — re-bind
  if (cached?.kind === 'guest' && !user.is_anonymous && cached.hostAccountId === user.id) {
    try {
      const entered = await api.hostEnterEvent(cached.eventId);
      const guest: Session = {
        kind: 'guest',
        eventId: entered.eventId,
        participantId: entered.participantId,
        hostAccountId: entered.hostAccountId,
      };
      await saveSession(guest);
      return guest;
    } catch (error) {
      console.warn('Could not restore host guest link', error);
      return cached;
    }
  }

  // A guest whose seat no longer exists (removed by the host) goes back to the start
  if (user.is_anonymous) {
    await saveSession(null);
    return null;
  }

  const member: Session = { kind: 'member', accountId: user.id };
  await saveSession(member);
  return member;
}

const RELOAD_DELAY_MS = 350;
const PRESENCE_EVERY_MS = 2 * 60 * 1000;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<AppData>(emptyData());
  const [eventCounts, setEventCounts] = useState<Record<string, number>>({});
  const [session, setSession] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const leavingRef = useRef(false);
  const pendingSlices = useRef(new Set<DataSlice>());
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPresence = useRef(0);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const conversationIdsRef = useRef(new Set<string>());
  useEffect(() => {
    conversationIdsRef.current = new Set(data.conversations.map((c) => c.id));
  }, [data.conversations]);

  const touchPresence = useCallback(() => {
    if (sessionRef.current?.kind !== 'guest') return;
    const now = Date.now();
    if (now - lastPresence.current < PRESENCE_EVERY_MS) return;
    lastPresence.current = now;
    api.touchPresence();
  }, []);

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setData(emptyData());
      setSession(null);
      sessionRef.current = null;
      return;
    }

    const resolved = await resolveSession(sessionRef.current);
    const nextSession = leavingRef.current ? resolved : stickGuestSession(sessionRef.current, resolved);
    sessionRef.current = nextSession;
    setSession(nextSession);
    if (nextSession) await saveSession(nextSession);

    let hostId =
      nextSession?.kind === 'member' ? nextSession.accountId : (nextSession?.hostAccountId ?? null);
    const eventId = nextSession?.kind === 'guest' ? nextSession.eventId : null;
    if (!hostId && nextSession === null) {
      const { data: auth } = await requireSupabase().auth.getUser();
      if (auth.user && !auth.user.is_anonymous) hostId = auth.user.id;
    }

    const [account, event] = await Promise.all([
      hostId ? api.loadAccountSnapshot(hostId) : Promise.resolve(null),
      eventId ? api.loadEventSnapshot(eventId) : Promise.resolve(null),
    ]);

    setEventCounts(account?.eventCounts ?? {});
    setData((prev) => {
      const events = [...(account?.events ?? [])];
      if (event?.event) {
        const index = events.findIndex((e) => e.id === event.event!.id);
        if (index >= 0) events[index] = event.event;
        else events.push(event.event);
      }
      // Never let a flaky roster request empty the people list mid-session
      const previousPeople = eventId ? prev.participants.filter((p) => p.eventId === eventId) : [];
      const participants =
        event && event.participants.length === 0 && previousPeople.length > 0
          ? previousPeople
          : (event?.participants ?? []);
      return {
        accounts: account?.account ? [account.account] : [],
        tenants: account?.tenant ? [account.tenant] : [],
        planUsage: account?.planUsage ?? null,
        events,
        participants,
        activities: event?.activities ?? [],
        bookings: event?.bookings ?? [],
        announcements: event?.announcements ?? [],
        infoCards: event?.infoCards ?? [],
        attachments: event?.attachments ?? [],
        conversations: event?.conversations ?? [],
        invites: event?.invites ?? [],
        notifications: event?.notifications ?? [],
      };
    });
    touchPresence();
  }, [touchPresence]);

  /** Reload only the named parts of the current event. */
  const reload = useCallback(async (slices: DataSlice[]) => {
    const current = sessionRef.current;
    if (!isSupabaseConfigured || current?.kind !== 'guest' || slices.length === 0) return;
    const eventId = current.eventId;
    const wanted = new Set(slices);
    const patch: Partial<AppData> = {};
    let event: EventRecord | null = null;

    await Promise.all(
      [...wanted].map(async (slice) => {
        try {
          if (slice === 'event') event = await api.fetchEvent(eventId);
          if (slice === 'people') {
            const people = await api.listEventPeople(eventId);
            if (people.length) patch.participants = people;
          }
          if (slice === 'activities') patch.activities = await api.fetchActivities(eventId);
          if (slice === 'bookings') patch.bookings = await api.fetchBookings(eventId);
          if (slice === 'announcements') patch.announcements = await api.fetchAnnouncements(eventId);
          if (slice === 'guide') {
            const [infoCards, attachments] = await Promise.all([
              api.fetchInfoCards(eventId),
              api.fetchEventAttachments(eventId),
            ]);
            patch.infoCards = infoCards;
            patch.attachments = attachments;
          }
          if (slice === 'conversations') patch.conversations = await api.fetchConversations(eventId);
          if (slice === 'invites') patch.invites = await api.fetchInvites(eventId);
          if (slice === 'notifications') patch.notifications = await api.fetchNotifications(eventId);
        } catch (error) {
          console.warn(`Could not reload ${slice}`, error);
        }
      })
    );

    // The user may have left the event while this was loading
    if (sessionRef.current?.kind !== 'guest' || sessionRef.current.eventId !== eventId) return;
    setData((prev) => ({
      ...prev,
      ...patch,
      events: event ? prev.events.map((e) => (e.id === event!.id ? event! : e)) : prev.events,
    }));
  }, []);

  /** Realtime bursts (e.g. 100 bookings) collapse into one reload per slice. */
  const scheduleReload = useCallback(
    (slice: DataSlice) => {
      pendingSlices.current.add(slice);
      if (reloadTimer.current) return;
      reloadTimer.current = setTimeout(() => {
        reloadTimer.current = null;
        const slices = [...pendingSlices.current];
        pendingSlices.current.clear();
        reload(slices).catch(console.warn);
      }, RELOAD_DELAY_MS);
    },
    [reload]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (isSupabaseConfigured) {
          await refresh();
        }
      } catch (error) {
        console.warn('Failed to restore session', error);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    if (!isSupabaseConfigured) return;

    const supabase = requireSupabase();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      // Avoid races that wipe in-event people on soft navigation
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
      refresh().catch(console.warn);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [refresh]);

  const eventIdInSession = session?.kind === 'guest' ? session.eventId : null;
  const participantIdInSession = session?.kind === 'guest' ? session.participantId : null;

  const isStaff = useMemo(() => {
    if (session?.kind !== 'guest') return false;
    if (session.hostAccountId) return true;
    const role = data.participants.find((p) => p.id === session.participantId)?.role;
    return role === 'admin' || role === 'host' || role === 'organizer';
  }, [data.participants, session]);

  // Live updates while inside an event. The database only sends rows this person may read.
  // Busy tables (bookings, messages) are applied straight from the change; quiet ones reload
  // just their own slice. Nothing here triggers a full refresh.
  useEffect(() => {
    if (!isSupabaseConfigured || !eventIdInSession || !participantIdInSession) return;
    const supabase = requireSupabase();
    const me = participantIdInSession;
    const eventFilter = `event_id=eq.${eventIdInSession}`;
    const changes = 'postgres_changes' as const;
    const table = (name: string, filter?: string, event: '*' | 'INSERT' | 'UPDATE' | 'DELETE' = '*') => ({
      event,
      schema: 'public',
      table: name,
      ...(filter ? { filter } : {}),
    });
    const reloads =
      (...slices: DataSlice[]) =>
      () =>
        slices.forEach(scheduleReload);

    const onBooking = (payload: { eventType: string; new: any; old: any }) => {
      setData((prev) => {
        if (payload.eventType === 'DELETE') {
          const id = payload.old?.id;
          return id ? { ...prev, bookings: prev.bookings.filter((b) => b.id !== id) } : prev;
        }
        const row = payload.new;
        // A host account also hears about its other events; ignore those
        if (!row?.id || !prev.activities.some((a) => a.id === row.activity_id)) return prev;
        const booking = mapBooking(row);
        return { ...prev, bookings: [...prev.bookings.filter((b) => b.id !== booking.id), booking] };
      });
    };

    const onMessage = (payload: { eventType: string; new: any }) => {
      const row = payload.new;
      if (payload.eventType !== 'INSERT' || !row?.conversation_id) {
        scheduleReload('conversations');
        return;
      }
      // A chat this device has not loaded yet (e.g. someone just started it)
      if (!conversationIdsRef.current.has(row.conversation_id)) {
        scheduleReload('conversations');
        return;
      }
      setData((prev) => {
        const conversation = prev.conversations.find((c) => c.id === row.conversation_id);
        if (!conversation || conversation.lastMessage?.id === row.id) return prev;
        return {
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id === row.conversation_id
              ? {
                  ...c,
                  lastMessage: {
                    id: row.id,
                    body: row.body ?? '',
                    createdAt: row.created_at,
                    senderParticipantId: row.sender_participant_id,
                    deleted: false,
                    fileCount: row.body ? 0 : 1,
                  },
                  unreadCount: c.unreadCount + (row.sender_participant_id === me ? 0 : 1),
                }
              : c
          ),
        };
      });
    };

    let wasSubscribed = false;
    let core = supabase
      .channel(`event-${eventIdInSession}-${me}`)
      .on(changes, table('messages'), onMessage)
      .on(changes, table('bookings'), onBooking)
      // Membership changes only: "read" markers also update this table and are not interesting
      .on(changes, table('conversation_members', undefined, 'INSERT'), reloads('conversations'))
      .on(changes, table('conversation_members', undefined, 'DELETE'), reloads('conversations'))
      .on(changes, table('conversations', eventFilter), reloads('conversations'))
      .on(changes, table('activities', eventFilter), reloads('activities'))
      .on(changes, table('announcements', eventFilter), reloads('announcements'))
      .on(changes, table('chat_invites', eventFilter), reloads('invites'))
      .on(changes, table('notifications', `participant_id=eq.${me}`), reloads('notifications'))
      .on(changes, table('events', `id=eq.${eventIdInSession}`), reloads('event'));

    // Hosts and helpers keep a live roster. Guests only need to know when people are
    // added or removed, and when their own details (e.g. room) change.
    core = isStaff
      ? core.on(changes, table('participants', eventFilter), reloads('people'))
      : core
          .on(changes, table('participants', eventFilter, 'INSERT'), reloads('people'))
          .on(changes, table('participants', eventFilter, 'DELETE'), reloads('people'))
          .on(changes, table('participants', `id=eq.${me}`, 'UPDATE'), reloads('people'));

    core.subscribe((status) => {
      // After a dropped connection, catch up on anything missed
      if (status === 'SUBSCRIBED') {
        if (wasSubscribed) refresh().catch(console.warn);
        wasSubscribed = true;
      }
    });

    // Separate channel: these tables only exist after the latest database update
    const guide = supabase
      .channel(`guide-${eventIdInSession}-${me}`)
      .on(changes, table('info_cards', eventFilter), reloads('guide'))
      .on(changes, table('attachments', eventFilter), reloads('guide'))
      .subscribe();

    return () => {
      supabase.removeChannel(core);
      supabase.removeChannel(guide);
    };
  }, [eventIdInSession, participantIdInSession, isStaff, refresh, scheduleReload]);

  // Coming back to the app: catch up and mark the guest as active
  useEffect(() => {
    if (!isSupabaseConfigured || !eventIdInSession) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh().catch(console.warn);
    });
    const timer = setInterval(touchPresence, PRESENCE_EVERY_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [eventIdInSession, refresh, touchPresence]);

  const currentAccount = useMemo(() => {
    if (!session) return null;
    if (session.kind === 'member') {
      return data.accounts.find((a) => a.id === session.accountId) ?? null;
    }
    if (session.hostAccountId) {
      return data.accounts.find((a) => a.id === session.hostAccountId) ?? null;
    }
    return null;
  }, [data.accounts, session]);

  const currentTenant = useMemo(() => {
    if (!currentAccount) return null;
    if (!currentAccount.tenantId) {
      return data.tenants.find((t) => t.ownerUserId === currentAccount.id) ?? null;
    }
    return data.tenants.find((t) => t.id === currentAccount.tenantId) ?? null;
  }, [currentAccount, data.tenants]);

  const currentParticipant = useMemo<Participant | null>(() => {
    if (!session || session.kind !== 'guest') return null;
    const found = data.participants.find((p) => p.id === session.participantId);
    if (found) return found;
    // Keep the event usable while the roster is still loading
    return {
      id: session.participantId,
      eventId: session.eventId,
      displayName: '',
      passwordHash: null,
      chatId: '',
      role: session.hostAccountId ? 'admin' : 'member',
      avatarUri: null,
      groupName: '',
      about: '',
      stayPlace: '',
      stayArea: '',
      stayRoom: '',
      stayNotes: '',
      phone: '',
      email: '',
      shareContact: false,
      dietary: '',
      medicalNotes: '',
      emergencyName: '',
      emergencyPhone: '',
      arrivalAt: null,
      departureAt: null,
      hostNotes: '',
      checkedInAt: null,
      joined: null,
      lastSeenAt: null,
      privateVisible: false,
      createdAt: new Date(0).toISOString(),
    };
  }, [data.participants, session]);

  const currentEvent = useMemo(() => {
    if (!session || session.kind !== 'guest') return null;
    return data.events.find((e) => e.id === session.eventId) ?? null;
  }, [data.events, session]);

  const isOwnerOfCurrentEvent = Boolean(
    currentEvent &&
      session?.kind === 'guest' &&
      (session.hostAccountId || currentParticipant?.role === 'admin')
  );

  const canManageCurrentEvent = Boolean(
    currentEvent && (isOwnerOfCurrentEvent || currentParticipant?.role === 'host')
  );

  const canOrganizeCurrentEvent = Boolean(
    currentEvent && (canManageCurrentEvent || currentParticipant?.role === 'organizer')
  );

  // --- Account -------------------------------------------------------------

  const signUpMember = useCallback(
    async (input: { name: string; email: string; password: string }) => {
      await api.signUpMember(input);
      await refresh();
    },
    [refresh]
  );

  const signInMember = useCallback(
    async (input: { email: string; password: string }) => {
      await api.signInMember(input);
      await refresh();
    },
    [refresh]
  );

  const signOut = useCallback(async () => {
    leavingRef.current = true;
    await saveSession(null);
    await api.signOutAll();
    sessionRef.current = null;
    setSession(null);
    setData(emptyData());
    setEventCounts({});
    leavingRef.current = false;
  }, []);

  const leaveEvent = useCallback(async () => {
    if (!isSupabaseConfigured) return 'welcome' as const;
    leavingRef.current = true;
    try {
      await saveSession(null);
      const supabase = requireSupabase();
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) {
        await supabase.from('guest_links').delete().eq('user_id', auth.user.id);
        if (auth.user.is_anonymous) {
          await api.signOutAll();
          sessionRef.current = null;
          setSession(null);
          setData(emptyData());
          return 'welcome' as const;
        }
      }
      const memberSession: Session | null = auth.user
        ? { kind: 'member', accountId: auth.user.id }
        : null;
      sessionRef.current = memberSession;
      setSession(memberSession);
      if (memberSession) await saveSession(memberSession);
      await refresh();
      return 'member' as const;
    } finally {
      leavingRef.current = false;
    }
  }, [refresh]);

  const updateProfile = useCallback(
    async (input: { name?: string; avatarUri?: string | null }) => {
      const account = await api.updateProfile(input);
      setData((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === account.id ? account : a)),
      }));
    },
    []
  );

  const loadDemo = useCallback(async () => {
    if (!session || session.kind !== 'member') {
      throw new Error('Sign in as a member first, then load the demo camp.');
    }
    const demo = await api.seedDemoForCurrentHost(session.accountId);
    await refresh();
    return { code: demo.code, eventPassword: demo.eventPassword };
  }, [refresh, session]);

  // --- Events --------------------------------------------------------------

  const replaceEvent = useCallback((event: EventRecord) => {
    setData((prev) => ({
      ...prev,
      events: prev.events.some((e) => e.id === event.id)
        ? prev.events.map((e) => (e.id === event.id ? event : e))
        : [event, ...prev.events],
    }));
  }, []);

  const createEvent = useCallback<AppContextValue['createEvent']>(
    async (input) => {
      const event = await api.createEvent(input);
      await refresh();
      return event;
    },
    [refresh]
  );

  const updateEventSettings = useCallback<AppContextValue['updateEventSettings']>(
    async (input) => {
      replaceEvent(await api.updateEventSettings(input));
    },
    [replaceEvent]
  );

  const updateEventDetails = useCallback<AppContextValue['updateEventDetails']>(
    async (eventId, patch) => {
      replaceEvent(await api.updateEventDetails(eventId, patch));
    },
    [replaceEvent]
  );

  const setEventCover = useCallback<AppContextValue['setEventCover']>(
    async (eventId, file) => {
      const previous = data.events.find((e) => e.id === eventId)?.coverPath;
      replaceEvent(await api.setEventCover(eventId, file, previous));
    },
    [data.events, replaceEvent]
  );

  const setChatMode = useCallback<AppContextValue['setChatMode']>(
    async (eventId, chatMode) => {
      replaceEvent(await api.setChatMode(eventId, chatMode));
    },
    [replaceEvent]
  );

  const deleteEvent = useCallback<AppContextValue['deleteEvent']>(
    async (eventId) => {
      leavingRef.current = true;
      try {
        await api.deleteEvent(eventId);
        const { data: auth } = await requireSupabase().auth.getUser();
        const memberSession: Session | null =
          auth.user && !auth.user.is_anonymous ? { kind: 'member', accountId: auth.user.id } : null;
        sessionRef.current = memberSession;
        setSession(memberSession);
        await saveSession(memberSession);
        await refresh();
      } finally {
        leavingRef.current = false;
      }
    },
    [refresh]
  );

  // --- Joining -------------------------------------------------------------

  const findEventByCode = useCallback(async (code: string) => api.findEventByCode(code), []);

  const listJoinParticipants = useCallback(
    async (code: string, eventPassword?: string) => api.listJoinParticipants(code, eventPassword),
    []
  );

  const enterSession = useCallback(
    async (next: { eventId: string; participantId: string; hostAccountId?: string }) => {
      const guestSession: Session = { kind: 'guest', ...next };
      sessionRef.current = guestSession;
      setSession(guestSession);
      await saveSession(guestSession);
      lastPresence.current = 0;
      await refresh();
    },
    [refresh]
  );

  const joinAsGuest = useCallback<AppContextValue['joinAsGuest']>(
    async (input) => {
      const joined = await api.guestJoin(input);
      await enterSession(joined);
      return { eventId: joined.eventId };
    },
    [enterSession]
  );

  const enterEventAsHost = useCallback(
    async (eventId: string) => {
      await enterSession(await api.hostEnterEvent(eventId));
    },
    [enterSession]
  );

  // --- People --------------------------------------------------------------

  const addParticipant = useCallback<AppContextValue['addParticipant']>(
    async (input) => {
      const participant = await api.addParticipant(input);
      await reload(['people']);
      return participant;
    },
    [reload]
  );

  const bulkAddParticipants = useCallback<AppContextValue['bulkAddParticipants']>(
    async (eventId, names, group) => {
      const added = await api.bulkAddParticipants(eventId, names, group);
      await reload(['people']);
      return added;
    },
    [reload]
  );

  const applyGuestImport = useCallback<AppContextValue['applyGuestImport']>(
    async (eventId, rows) => {
      let added = 0;
      let updated = 0;
      try {
        for (const row of rows) {
          if (row.action === 'add') {
            const person = await api.addParticipant({
              eventId,
              displayName: row.incoming.name.trim(),
              role: 'member',
              group: row.incoming.group || undefined,
            });
            const patch = { ...row.patch };
            delete patch.groupName;
            if (Object.keys(patch).length) await api.updateParticipantProfile(person.id, patch);
            if (row.checkIn) await api.setCheckedIn(person.id, true);
            added += 1;
          } else if (row.action === 'update' && row.participantId) {
            if (Object.keys(row.patch).length) await api.updateParticipantProfile(row.participantId, row.patch);
            if (row.checkIn) await api.setCheckedIn(row.participantId, true);
            updated += 1;
          }
        }
      } finally {
        await reload(['people']);
      }
      return { added, updated };
    },
    [reload]
  );

  const updateParticipantRole = useCallback(
    async (participantId: string, role: ParticipantRole) => {
      await api.updateParticipantRole(participantId, role);
      await reload(['people']);
    },
    [reload]
  );

  const updateParticipantProfile = useCallback<AppContextValue['updateParticipantProfile']>(
    async (participantId, patch) => {
      await api.updateParticipantProfile(participantId, patch);
      await reload(['people']);
    },
    [reload]
  );

  const uploadParticipantAvatar = useCallback<AppContextValue['uploadParticipantAvatar']>(
    async (participantId, file) => {
      const current = sessionRef.current;
      if (current?.kind !== 'guest') return;
      await api.uploadParticipantAvatar(current.eventId, participantId, file);
      await reload(['people']);
    },
    [reload]
  );

  const setParticipantPassword = useCallback(
    async (participantId: string, password: string) => {
      await api.setParticipantPassword(participantId, password);
      await reload(['people']);
    },
    [reload]
  );

  const setCheckedIn = useCallback(
    async (participantId: string, checkedIn: boolean) => {
      // Instant feedback at the check-in desk
      setData((prev) => ({
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === participantId
            ? { ...p, checkedInAt: checkedIn ? (p.checkedInAt ?? new Date().toISOString()) : null }
            : p
        ),
      }));
      try {
        await api.setCheckedIn(participantId, checkedIn);
      } catch (error) {
        await reload(['people']);
        throw error;
      }
    },
    [reload]
  );

  const removeParticipant = useCallback(
    async (participantId: string) => {
      await api.removeParticipant(participantId);
      setData((prev) => ({
        ...prev,
        participants: prev.participants.filter((p) => p.id !== participantId),
        bookings: prev.bookings.filter((b) => b.participantId !== participantId),
      }));
      await reload(['bookings', 'conversations']);
    },
    [reload]
  );

  const reloadEventPeople = useCallback(async () => reload(['people']), [reload]);

  // --- Activities ----------------------------------------------------------

  const saveActivity = useCallback<AppContextValue['saveActivity']>(
    async (eventId, activityId, input, options) => {
      const activity = await api.saveActivity(eventId, activityId, input, options);
      if (!options?.skipReload) await reload(['activities', 'bookings']);
      return activity;
    },
    [reload]
  );

  const setActivityCancelled = useCallback(
    async (activityId: string, cancelled: boolean) => {
      const activity = await api.setActivityCancelled(activityId, cancelled);
      setData((prev) => ({
        ...prev,
        activities: prev.activities.map((a) => (a.id === activity.id ? activity : a)),
      }));
    },
    []
  );

  const deleteActivity = useCallback(async (activityId: string) => {
    await api.deleteActivity(activityId);
    setData((prev) => ({
      ...prev,
      activities: prev.activities.filter((a) => a.id !== activityId),
      bookings: prev.bookings.filter((b) => b.activityId !== activityId),
      attachments: prev.attachments.filter((a) => a.ownerId !== activityId),
    }));
  }, []);

  const toggleBooking = useCallback(
    async (activityId: string) => {
      const result = await api.toggleBooking(activityId);
      await reload(['bookings']);
      return result;
    },
    [reload]
  );

  const setBooking = useCallback(
    async (activityId: string, participantId: string, booked: boolean) => {
      await api.setBooking(activityId, participantId, booked);
      await reload(['bookings']);
    },
    [reload]
  );

  // --- Updates and guide ---------------------------------------------------

  const saveAnnouncement = useCallback<AppContextValue['saveAnnouncement']>(
    async (input) => {
      const announcement = await api.saveAnnouncement(input);
      setData((prev) => ({
        ...prev,
        announcements: [announcement, ...prev.announcements.filter((a) => a.id !== announcement.id)],
      }));
      return announcement;
    },
    []
  );

  const deleteAnnouncement = useCallback(async (announcementId: string) => {
    await api.deleteAnnouncement(announcementId);
    setData((prev) => ({
      ...prev,
      announcements: prev.announcements.filter((a) => a.id !== announcementId),
      attachments: prev.attachments.filter((a) => a.ownerId !== announcementId),
    }));
  }, []);

  const saveInfoCard = useCallback<AppContextValue['saveInfoCard']>(
    async (input) => {
      const card = await api.saveInfoCard(input);
      setData((prev) => ({
        ...prev,
        infoCards: prev.infoCards.some((c) => c.id === card.id)
          ? prev.infoCards.map((c) => (c.id === card.id ? card : c))
          : [...prev.infoCards, card],
      }));
      return card;
    },
    []
  );

  const deleteInfoCard = useCallback(async (cardId: string) => {
    await api.deleteInfoCard(cardId);
    setData((prev) => ({
      ...prev,
      infoCards: prev.infoCards.filter((c) => c.id !== cardId),
      attachments: prev.attachments.filter((a) => a.ownerId !== cardId),
    }));
  }, []);

  const moveInfoCard = useCallback(
    async (cardId: string, direction: -1 | 1) => {
      await api.moveInfoCard(cardId, direction);
      await reload(['guide']);
    },
    [reload]
  );

  const addAttachment = useCallback<AppContextValue['addAttachment']>(async (input) => {
    const attachment = await api.addAttachment(input);
    setData((prev) => ({
      ...prev,
      attachments: [...prev.attachments.filter((a) => a.id !== attachment.id), attachment],
    }));
  }, []);

  const deleteAttachment = useCallback(async (attachmentId: string) => {
    await api.deleteAttachment(attachmentId);
    setData((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((a) => a.id !== attachmentId),
    }));
  }, []);

  // --- Chat ----------------------------------------------------------------

  const ensureGroupConversation = useCallback(
    async (eventId: string) => api.ensureGroupConversation(eventId),
    []
  );

  const sendChatInvite = useCallback(
    async (toParticipantId: string) => {
      await api.sendChatInvite(toParticipantId);
      await reload(['invites']);
    },
    [reload]
  );

  const sendChatInviteByCode = useCallback(
    async (chatId: string) => {
      await api.sendChatInviteByCode(chatId);
      await reload(['invites']);
    },
    [reload]
  );

  const respondToInvite = useCallback(
    async (inviteId: string, accept: boolean) => {
      await api.respondToInvite(inviteId, accept);
      await reload(['invites', 'conversations', 'notifications']);
    },
    [reload]
  );

  const getOrCreateDirectConversation = useCallback(
    async (otherParticipantId: string) => {
      const id = await api.getOrCreateDirectConversation(otherParticipantId);
      await reload(['conversations']);
      return id;
    },
    [reload]
  );

  const createGroupChat = useCallback(
    async (title: string, memberIds: string[]) => {
      const id = await api.createGroupChat(title, memberIds);
      await reload(['conversations']);
      return id;
    },
    [reload]
  );

  const updateGroupChat = useCallback(
    async (conversationId: string, title: string, memberIds: string[] | null) => {
      await api.updateGroupChat(conversationId, title, memberIds);
      await reload(['conversations']);
    },
    [reload]
  );

  const deleteGroupChat = useCallback(async (conversationId: string) => {
    await api.deleteGroupChat(conversationId);
    setData((prev) => ({
      ...prev,
      conversations: prev.conversations.filter((c) => c.id !== conversationId),
    }));
  }, []);

  const markConversationRead = useCallback(async (conversationId: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: 0, myLastReadAt: now } : c
      ),
      notifications: prev.notifications.map((n) =>
        n.refId === conversationId && !n.readAt && (n.kind === 'message' || n.kind === 'group_add')
          ? { ...n, readAt: now }
          : n
      ),
    }));
    await api.markConversationRead(conversationId);
    // A reload that was already on its way may have brought the old count back
    setData((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId && c.unreadCount > 0 ? { ...c, unreadCount: 0 } : c
      ),
    }));
  }, []);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notificationId && !n.readAt ? { ...n, readAt: now } : n
      ),
    }));
    await api.markNotificationRead(notificationId);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const now = new Date().toISOString();
    setData((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.readAt ? n : { ...n, readAt: now })),
    }));
    await api.markAllNotificationsRead();
  }, []);

  // --- Selectors -----------------------------------------------------------

  const conversationUnreadCount = useCallback(
    (conversationId: string) =>
      data.conversations.find((c) => c.id === conversationId)?.unreadCount ?? 0,
    [data.conversations]
  );

  const unreadMessageCount = useMemo(
    () =>
      currentEvent
        ? data.conversations
            .filter((c) => c.eventId === currentEvent.id)
            .reduce((sum, c) => sum + c.unreadCount, 0)
        : 0,
    [currentEvent, data.conversations]
  );

  const unreadInviteCount = useMemo(() => {
    if (!currentParticipant || !currentEvent) return 0;
    return data.invites.filter(
      (i) =>
        i.eventId === currentEvent.id &&
        i.toParticipantId === currentParticipant.id &&
        i.status === 'pending'
    ).length;
  }, [currentEvent, currentParticipant, data.invites]);

  // Chat messages already show on the Chat tab, so the bell only counts everything else
  const unreadNotificationCount = useMemo(() => {
    if (!currentParticipant || !currentEvent) return 0;
    return data.notifications.filter(
      (n) =>
        n.eventId === currentEvent.id &&
        n.participantId === currentParticipant.id &&
        !n.readAt &&
        n.kind !== 'message'
    ).length;
  }, [currentEvent, currentParticipant, data.notifications]);

  const selectors = useMemo(
    () => ({
      bookingsForActivity: (activityId: string) =>
        data.bookings
          .filter((b) => b.activityId === activityId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      participantsForEvent: (eventId: string) =>
        data.participants
          .filter((p) => p.eventId === eventId)
          .sort((a, b) => a.displayName.localeCompare(b.displayName)),
      activitiesForEvent: (eventId: string) =>
        data.activities
          .filter((a) => a.eventId === eventId)
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
      announcementsForEvent: (eventId: string) =>
        data.announcements
          .filter((a) => a.eventId === eventId)
          .sort(
            (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt)
          ),
      infoCardsForEvent: (eventId: string) =>
        data.infoCards
          .filter((c) => c.eventId === eventId)
          .sort(
            (a, b) =>
              Number(b.pinned) - Number(a.pinned) ||
              a.sortOrder - b.sortOrder ||
              a.createdAt.localeCompare(b.createdAt)
          ),
      attachmentsFor: (ownerType: AttachmentOwner, ownerId: string) =>
        data.attachments.filter((a) => a.ownerType === ownerType && a.ownerId === ownerId),
      eventsForHost: (hostId: string) =>
        data.events
          .filter((e) => e.hostId === hostId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    }),
    [data]
  );

  const eventPeopleCount = useCallback(
    (eventId: string) =>
      eventCounts[eventId] ?? data.participants.filter((p) => p.eventId === eventId).length,
    [data.participants, eventCounts]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      configured: isSupabaseConfigured,
      data,
      session,
      currentAccount,
      currentTenant,
      planUsage: data.planUsage,
      currentParticipant,
      currentEvent,
      canManageCurrentEvent,
      canOrganizeCurrentEvent,
      isOwnerOfCurrentEvent,
      refresh,
      reload,
      signUpMember,
      signInMember,
      signOut,
      leaveEvent,
      updateProfile,
      loadDemo,
      createEvent,
      updateEventSettings,
      updateEventDetails,
      setEventCover,
      setChatMode,
      deleteEvent,
      findEventByCode,
      listJoinParticipants,
      joinAsGuest,
      enterEventAsHost,
      addParticipant,
      bulkAddParticipants,
      applyGuestImport,
      updateParticipantRole,
      updateParticipantProfile,
      uploadParticipantAvatar,
      setParticipantPassword,
      setCheckedIn,
      removeParticipant,
      reloadEventPeople,
      saveActivity,
      setActivityCancelled,
      deleteActivity,
      toggleBooking,
      setBooking,
      saveAnnouncement,
      deleteAnnouncement,
      saveInfoCard,
      deleteInfoCard,
      moveInfoCard,
      addAttachment,
      deleteAttachment,
      ensureGroupConversation,
      sendChatInvite,
      sendChatInviteByCode,
      respondToInvite,
      getOrCreateDirectConversation,
      createGroupChat,
      updateGroupChat,
      deleteGroupChat,
      markConversationRead,
      markNotificationRead,
      markAllNotificationsRead,
      ...selectors,
      eventPeopleCount,
      unreadMessageCount,
      unreadInviteCount,
      unreadNotificationCount,
      conversationUnreadCount,
    }),
    [
      ready,
      data,
      session,
      currentAccount,
      currentTenant,
      currentParticipant,
      currentEvent,
      canManageCurrentEvent,
      canOrganizeCurrentEvent,
      isOwnerOfCurrentEvent,
      refresh,
      reload,
      signUpMember,
      signInMember,
      signOut,
      leaveEvent,
      updateProfile,
      loadDemo,
      createEvent,
      updateEventSettings,
      updateEventDetails,
      setEventCover,
      setChatMode,
      deleteEvent,
      findEventByCode,
      listJoinParticipants,
      joinAsGuest,
      enterEventAsHost,
      addParticipant,
      bulkAddParticipants,
      applyGuestImport,
      updateParticipantRole,
      updateParticipantProfile,
      uploadParticipantAvatar,
      setParticipantPassword,
      setCheckedIn,
      removeParticipant,
      reloadEventPeople,
      saveActivity,
      setActivityCancelled,
      deleteActivity,
      toggleBooking,
      setBooking,
      saveAnnouncement,
      deleteAnnouncement,
      saveInfoCard,
      deleteInfoCard,
      moveInfoCard,
      addAttachment,
      deleteAttachment,
      ensureGroupConversation,
      sendChatInvite,
      sendChatInviteByCode,
      respondToInvite,
      getOrCreateDirectConversation,
      createGroupChat,
      updateGroupChat,
      deleteGroupChat,
      markConversationRead,
      markNotificationRead,
      markAllNotificationsRead,
      selectors,
      eventPeopleCount,
      unreadMessageCount,
      unreadInviteCount,
      unreadNotificationCount,
      conversationUnreadCount,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
