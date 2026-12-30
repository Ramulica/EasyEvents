import { format } from 'date-fns';

import type { ParticipantPatch } from './api';
import { en } from './i18n/en';
import { ro } from './i18n/ro';
import type { Participant } from './types';

/** Columns written by the guest list download, in the same order. */
export const GUEST_COLUMNS = [
  'name',
  'role',
  'group',
  'joined',
  'checkedIn',
  'phone',
  'email',
  'place',
  'area',
  'room',
  'arrival',
  'departure',
  'dietary',
  'medical',
  'emergencyName',
  'emergencyPhone',
  'notes',
] as const;

export type GuestColumn = (typeof GUEST_COLUMNS)[number];

export type GuestFields = Record<GuestColumn, string>;

export type GuestImportAction = 'add' | 'update' | 'same' | 'skip';

export type GuestImportRow = {
  line: number;
  action: GuestImportAction;
  reason: 'ambiguous' | 'duplicate' | 'noName' | 'limit' | null;
  participantId: string | null;
  incoming: GuestFields;
  current: GuestFields | null;
  changed: GuestColumn[];
  patch: ParticipantPatch;
  checkIn: boolean;
};

const HEADER_ALIASES: Record<string, GuestColumn> = {};
for (const dict of [en.report, ro.report]) {
  for (const column of GUEST_COLUMNS) {
    HEADER_ALIASES[normalizeHeader(dict[column])] = column;
  }
}
// Plain English keys, in case a spreadsheet renamed the columns that way.
for (const column of GUEST_COLUMNS) HEADER_ALIASES[column.toLowerCase()] = column;

function normalizeHeader(value: string) {
  return value.replace(/^\uFEFF/, '').trim().toLowerCase();
}

function emptyFields(): GuestFields {
  return {
    name: '',
    role: '',
    group: '',
    joined: '',
    checkedIn: '',
    phone: '',
    email: '',
    place: '',
    area: '',
    room: '',
    arrival: '',
    departure: '',
    dietary: '',
    medical: '',
    emergencyName: '',
    emergencyPhone: '',
    notes: '',
  };
}

const stamp = (value: string | null) => (value ? format(new Date(value), 'yyyy-MM-dd HH:mm') : '');

/** The same text the guest list download writes for one person. */
export function fieldsFromPerson(person: Participant, roleLabel: string, yes: string, no: string): GuestFields {
  return {
    name: person.displayName,
    role: roleLabel,
    group: person.groupName,
    joined: person.joined == null ? '' : person.joined ? yes : no,
    checkedIn: stamp(person.checkedInAt),
    phone: person.phone,
    email: person.email,
    place: person.stayPlace,
    area: person.stayArea,
    room: person.stayRoom,
    arrival: stamp(person.arrivalAt),
    departure: stamp(person.departureAt),
    dietary: person.dietary,
    medical: person.medicalNotes,
    emergencyName: person.emergencyName,
    emergencyPhone: person.emergencyPhone,
    notes: person.hostNotes,
  };
}

function cleanCell(value: string) {
  let text = value.replace(/^\uFEFF/, '').trim();
  // The download prefixes a quote so spreadsheets do not run the cell as a formula
  if (text.startsWith("'") && /^[=+\-@\t\r]/.test(text.slice(1))) text = text.slice(1);
  return text;
}

function detectDelimiter(headerLine: string) {
  const commas = (headerLine.match(/,/g) ?? []).length;
  const semis = (headerLine.match(/;/g) ?? []).length;
  const tabs = (headerLine.match(/\t/g) ?? []).length;
  if (tabs > commas && tabs > semis) return '\t';
  if (semis > commas) return ';';
  return ',';
}

/** Reads a CSV, including quoted cells and a leading Excel BOM. */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = source.split('\n');
  const start = lines[0]?.toLowerCase().startsWith('sep=') ? 1 : 0;
  const body = lines.slice(start).join('\n');
  const delimiter = detectDelimiter(lines[start] ?? '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

function stampFromParts(year: string, month: string, day: string, timePart?: string) {
  const time = timePart ? timePart.padStart(5, '0') : '00:00';
  const date = new Date(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T${time}:00`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function parseStamp(value: string): string | null | undefined {
  const text = value.trim();
  if (!text) return null;
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}:\d{2})(?::\d{2})?)?/);
  if (iso) return stampFromParts(iso[1], iso[2], iso[3], iso[4]);
  // Spreadsheets often rewrite the download as day.month.year
  const dmy = text.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[ T](\d{1,2}:\d{2})(?::\d{2})?)?/);
  if (dmy) return stampFromParts(dmy[3], dmy[2], dmy[1], dmy[4]);
  return undefined;
}

const nameKey = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

function patchFor(incoming: GuestFields, current: GuestFields | null): { patch: ParticipantPatch; changed: GuestColumn[] } {
  const patch: ParticipantPatch = {};
  const changed: GuestColumn[] = [];
  const set = (column: GuestColumn, key: keyof ParticipantPatch, next: string, prev: string) => {
    if (next === prev) return;
    (patch as Record<string, string>)[key] = next;
    changed.push(column);
  };

  set('group', 'groupName', incoming.group, current?.group ?? '');
  set('phone', 'phone', incoming.phone, current?.phone ?? '');
  set('email', 'email', incoming.email, current?.email ?? '');
  set('place', 'stayPlace', incoming.place, current?.place ?? '');
  set('area', 'stayArea', incoming.area, current?.area ?? '');
  set('room', 'stayRoom', incoming.room, current?.room ?? '');
  set('dietary', 'dietary', incoming.dietary, current?.dietary ?? '');
  set('medical', 'medicalNotes', incoming.medical, current?.medical ?? '');
  set('emergencyName', 'emergencyName', incoming.emergencyName, current?.emergencyName ?? '');
  set('emergencyPhone', 'emergencyPhone', incoming.emergencyPhone, current?.emergencyPhone ?? '');
  set('notes', 'hostNotes', incoming.notes, current?.notes ?? '');

  for (const [column, key] of [
    ['arrival', 'arrivalAt'],
    ['departure', 'departureAt'],
  ] as const) {
    const parsed = parseStamp(incoming[column]);
    if (parsed === undefined) continue;
    const prev = current?.[column] ?? '';
    const next = stamp(parsed);
    if (next === prev) continue;
    patch[key] = parsed;
    changed.push(column);
  }

  return { patch, changed };
}

export function readGuestFile(text: string): GuestFields[] {
  const table = parseCsv(text);
  if (table.length < 2) throw new Error('empty');
  const headers = table[0].map((header) => HEADER_ALIASES[normalizeHeader(header)] ?? null);
  if (!headers.includes('name')) throw new Error('bad');

  return table.slice(1).map((cells) => {
    const fields = emptyFields();
    headers.forEach((column, index) => {
      if (!column) return;
      fields[column] = cleanCell(cells[index] ?? '');
    });
    fields.name = fields.name.slice(0, 80);
    return fields;
  });
}

/** Compares the file with the people already in the event. Nothing is saved here. */
export function planGuestImport(
  fileRows: GuestFields[],
  people: Participant[],
  options: {
    roleLabel: (person: Participant) => string;
    yes: string;
    no: string;
    maxPeople: number | null;
  }
): GuestImportRow[] {
  const byName = new Map<string, Participant[]>();
  for (const person of people) {
    const key = nameKey(person.displayName);
    const list = byName.get(key);
    if (list) list.push(person);
    else byName.set(key, [person]);
  }

  const seen = new Set<string>();
  let seatsLeft = options.maxPeople == null ? Number.POSITIVE_INFINITY : Math.max(0, options.maxPeople - people.length);
  const planned: GuestImportRow[] = [];

  fileRows.forEach((incoming, index) => {
    const line = index + 2;
    const key = nameKey(incoming.name);
    if (!key) {
      planned.push({
        line,
        action: 'skip',
        reason: 'noName',
        participantId: null,
        incoming,
        current: null,
        changed: [],
        patch: {},
        checkIn: false,
      });
      return;
    }
    if (seen.has(key)) {
      planned.push({
        line,
        action: 'skip',
        reason: 'duplicate',
        participantId: null,
        incoming,
        current: null,
        changed: [],
        patch: {},
        checkIn: false,
      });
      return;
    }
    seen.add(key);

    const matches = byName.get(key) ?? [];
    if (matches.length > 1) {
      planned.push({
        line,
        action: 'skip',
        reason: 'ambiguous',
        participantId: null,
        incoming,
        current: null,
        changed: [],
        patch: {},
        checkIn: false,
      });
      return;
    }

    const person = matches[0];
    if (!person) {
      if (seatsLeft <= 0) {
        planned.push({
          line,
          action: 'skip',
          reason: 'limit',
          participantId: null,
          incoming,
          current: null,
          changed: [],
          patch: {},
          checkIn: false,
        });
        return;
      }
      seatsLeft -= 1;
      const { patch, changed } = patchFor(incoming, null);
      planned.push({
        line,
        action: 'add',
        reason: null,
        participantId: null,
        incoming,
        current: null,
        changed: ['name', ...changed],
        patch,
        checkIn: Boolean(incoming.checkedIn),
      });
      return;
    }

    const current = fieldsFromPerson(person, options.roleLabel(person), options.yes, options.no);
    const { patch, changed } = patchFor(incoming, current);
    const checkIn = Boolean(incoming.checkedIn) && !person.checkedInAt;
    if (checkIn) changed.push('checkedIn');
    planned.push({
      line,
      action: changed.length ? 'update' : 'same',
      reason: null,
      participantId: person.id,
      incoming,
      current,
      changed,
      patch,
      checkIn,
    });
  });

  return planned;
}
