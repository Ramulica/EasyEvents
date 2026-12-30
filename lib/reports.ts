import { format } from 'date-fns';

import type { TranslationKey } from './i18n';
import { exportCsv, safeFileName } from './export';
import type { Activity, Booking, EventRecord, Participant } from './types';

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;
type Row = (string | number | null | undefined)[];

const stamp = (value: string | null) => (value ? format(new Date(value), 'yyyy-MM-dd HH:mm') : '');
const yesNo = (t: Translate, value: boolean | null) => (value == null ? '' : value ? t('common.yes') : t('common.no'));
const byName = (a: Participant, b: Participant) => a.displayName.localeCompare(b.displayName);

/** Everyone in the event with the details hosts collect (spreadsheet file). */
export function exportGuestList(event: EventRecord, people: Participant[], t: Translate) {
  const rows: Row[] = [
    [
      t('report.name'),
      t('report.role'),
      t('report.group'),
      t('report.joined'),
      t('report.checkedIn'),
      t('report.phone'),
      t('report.email'),
      t('report.place'),
      t('report.area'),
      t('report.room'),
      t('report.arrival'),
      t('report.departure'),
      t('report.dietary'),
      t('report.medical'),
      t('report.emergencyName'),
      t('report.emergencyPhone'),
      t('report.notes'),
    ],
  ];
  for (const p of [...people].sort(byName)) {
    rows.push([
      p.displayName,
      t(`roles.${p.role}` as TranslationKey),
      p.groupName,
      yesNo(t, p.joined),
      stamp(p.checkedInAt),
      p.phone,
      p.email,
      p.stayPlace,
      p.stayArea,
      p.stayRoom,
      stamp(p.arrivalAt),
      stamp(p.departureAt),
      p.dietary,
      p.medicalNotes,
      p.emergencyName,
      p.emergencyPhone,
      p.hostNotes,
    ]);
  }
  return exportCsv(`${safeFileName(event.name)}-${safeFileName(t('report.guestListFile'))}`, rows);
}

/** Who sleeps where, ordered by place and room. */
export function exportRoomingList(event: EventRecord, people: Participant[], t: Translate) {
  const key = (p: Participant) =>
    [p.stayPlace || '\uffff', p.stayArea, p.stayRoom.padStart(8, '0'), p.displayName].join('|').toLowerCase();
  const rows: Row[] = [
    [
      t('report.place'),
      t('report.area'),
      t('report.room'),
      t('report.name'),
      t('report.group'),
      t('report.roomNotes'),
      t('report.arrival'),
      t('report.departure'),
    ],
  ];
  for (const p of [...people].sort((a, b) => key(a).localeCompare(key(b)))) {
    rows.push([
      p.stayPlace,
      p.stayArea,
      p.stayRoom,
      p.displayName,
      p.groupName,
      p.stayNotes,
      stamp(p.arrivalAt),
      stamp(p.departureAt),
    ]);
  }
  return exportCsv(`${safeFileName(event.name)}-${safeFileName(t('report.roomingFile'))}`, rows);
}

/** One line per booking, so leaders can print who is coming to each activity. */
export function exportSignUps(
  event: EventRecord,
  activities: Activity[],
  bookings: Booking[],
  people: Participant[],
  t: Translate
) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const rows: Row[] = [
    [
      t('report.activity'),
      t('report.starts'),
      t('report.location'),
      t('report.name'),
      t('report.group'),
      t('report.status'),
      t('report.phone'),
      t('report.dietary'),
    ],
  ];
  const ordered = [...activities].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const activity of ordered) {
    const list = bookings
      .filter((b) => b.activityId === activity.id)
      .sort((a, b) =>
        a.status === b.status ? a.createdAt.localeCompare(b.createdAt) : a.status === 'confirmed' ? -1 : 1
      );
    for (const booking of list) {
      const person = byId.get(booking.participantId);
      if (!person) continue;
      rows.push([
        activity.title,
        stamp(activity.startsAt),
        activity.location,
        person.displayName,
        person.groupName,
        booking.status === 'waitlist' ? t('report.waitlist') : t('report.confirmed'),
        person.phone,
        person.dietary,
      ]);
    }
  }
  return exportCsv(`${safeFileName(event.name)}-${safeFileName(t('report.signUpsFile'))}`, rows);
}
