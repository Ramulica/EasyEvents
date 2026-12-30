import type { EventRecord } from './types';

export type EventStatus = 'upcoming' | 'live' | 'finished';

export function eventStatus(event: Pick<EventRecord, 'startsAt' | 'endsAt'>, now = new Date()): EventStatus {
  const start = new Date(event.startsAt).getTime();
  const end = new Date(event.endsAt).getTime();
  const t = now.getTime();
  if (t < start) return 'upcoming';
  if (t > end) return 'finished';
  return 'live';
}
