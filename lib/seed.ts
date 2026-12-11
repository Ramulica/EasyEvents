import {
  atCampDay,
  CAMPING_ACTIVITIES,
  CAMPING_EVENT,
  campingWindow,
} from './campingSchedule';
import { createChatId, createId, hashSecret } from './crypto';
import type { AppData } from './types';

export async function createDemoSeed(): Promise<AppData> {
  const hostId = createId('acc');
  const eventId = createId('evt');
  const hostPassword = await hashSecret('host123');
  const eventPassword = null;

  const participants = [
    { name: 'Maya Host', password: null as string | null, role: 'admin' as const },
    { name: 'Alex Rivera', password: 'alex123', role: 'host' as const },
    { name: 'Jordan Lee', password: null, role: 'member' as const },
    { name: 'Sam Patel', password: 'sam123', role: 'member' as const },
    { name: 'Casey Kim', password: null, role: 'member' as const },
  ];

  const participantRecords = await Promise.all(
    participants.map(async (p) => ({
      id: createId('part'),
      eventId,
      displayName: p.name,
      passwordHash: p.password ? await hashSecret(p.password) : null,
      chatId: createChatId(),
      role: p.role,
      avatarUri: null,
      createdAt: new Date().toISOString(),
    }))
  );

  const { start: campStart, end: campEnd } = campingWindow();
  const activities = CAMPING_ACTIVITIES.map((a) => {
    const starts = atCampDay(campStart, a.dayOffset, a.startHour, a.startMinute);
    const ends = atCampDay(campStart, a.dayOffset, a.endHour, a.endMinute);
    return {
      id: createId('act'),
      eventId,
      title: a.title,
      description: a.description,
      location: a.location,
      startsAt: starts.toISOString(),
      endsAt: ends.toISOString(),
      capacity: a.capacity,
      createdAt: new Date().toISOString(),
    };
  });

  const groupConversation = {
    id: createId('conv'),
    eventId,
    isGroup: true,
    title: 'Camp chat',
    createdByParticipantId: null,
    participantIds: participantRecords.map((p) => p.id),
    myLastReadAt: null,
    createdAt: new Date().toISOString(),
  };

  const tenantId = createId('tenant');

  return {
    accounts: [
      {
        id: hostId,
        email: 'host@easyevents.app',
        name: 'Maya Host',
        passwordHash: hostPassword,
        avatarUri: null,
        tenantId,
        createdAt: new Date().toISOString(),
      },
    ],
    tenants: [
      {
        id: tenantId,
        name: "Maya Host's workspace",
        slug: 'maya-host',
        ownerUserId: hostId,
        plan: 'free' as const,
        createdAt: new Date().toISOString(),
      },
    ],
    events: [
      {
        id: eventId,
        code: CAMPING_EVENT.code,
        name: CAMPING_EVENT.name,
        description: CAMPING_EVENT.description,
        hostId,
        tenantId,
        passwordHash: eventPassword,
        chatMode: 'open',
        startsAt: campStart.toISOString(),
        endsAt: campEnd.toISOString(),
        createdAt: new Date().toISOString(),
      },
    ],
    participants: participantRecords,
    activities,
    bookings: [
      {
        id: createId('book'),
        activityId: activities[0].id,
        participantId: participantRecords[1].id,
        createdAt: new Date().toISOString(),
      },
      {
        id: createId('book'),
        activityId: activities[1].id,
        participantId: participantRecords[2].id,
        createdAt: new Date().toISOString(),
      },
    ],
    announcements: [
      {
        id: createId('news'),
        eventId,
        title: 'Welcome to Mountain Trail Camping',
        body: 'Code TEST123 is live for 7 days starting tomorrow. Open Calendar to book kayak, hikes, and campfires. Dinner is at 18:30 in the dining hall every evening.',
        createdAt: new Date().toISOString(),
        createdByHostId: hostId,
      },
    ],
    conversations: [groupConversation],
    invites: [],
    notifications: [],
    messages: [
      {
        id: createId('msg'),
        conversationId: groupConversation.id,
        senderParticipantId: participantRecords[1].id,
        body: 'Who is joining kayaking later?',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}
