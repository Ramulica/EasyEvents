import type { Locale } from './index';

/**
 * The database explains refusals in English. These are the Romanian versions of the
 * messages a person can actually run into; anything else is shown as it arrives.
 */
const RO: Record<string, string> = {
  'Not allowed': 'Nu ai permisiunea pentru această acțiune.',
  'Sign in required': 'Trebuie să te autentifici.',
  'Not signed in': 'Trebuie să te autentifici.',
  'Event not found': 'Evenimentul nu a fost găsit.',
  'Too many attempts. Try again in a few minutes.': 'Prea multe încercări. Reîncearcă peste câteva minute.',
  'Incorrect password': 'Parolă greșită.',
  'Participant not found': 'Persoana nu a fost găsită.',
  'Person not found': 'Persoana nu a fost găsită.',
  'The owner signs in with their account': 'Proprietarul intră cu contul său.',
  'This person needs a password first. Ask the host to set one.':
    'Această persoană are nevoie mai întâi de o parolă. Roagă gazda să seteze una.',
  'Create a host account to make events': 'Creează un cont de gazdă pentru a face evenimente.',
  'Give the event a name': 'Dă un nume evenimentului.',
  'The end date must be after the start date': 'Data de sfârșit trebuie să fie după data de început.',
  'Only the owner can delete this event': 'Doar proprietarul poate șterge evenimentul.',
  'Enter a name': 'Introdu un nume.',
  'A participant with that name already exists': 'Există deja o persoană cu acest nume.',
  'Hosts and helpers need a password': 'Gazdele și ajutoarele au nevoie de o parolă.',
  'Only the owner can add hosts': 'Doar proprietarul poate adăuga gazde.',
  'The owner role cannot be changed': 'Rolul proprietarului nu poate fi schimbat.',
  'There is only one owner': 'Există un singur proprietar.',
  'Only the owner can change hosts': 'Doar proprietarul poate schimba gazdele.',
  'Set a password for this person first': 'Setează mai întâi o parolă pentru această persoană.',
  'Only hosts can change that': 'Doar gazdele pot schimba asta.',
  'Use at least 4 characters': 'Folosește cel puțin 4 caractere.',
  'You cannot remove the owner': 'Proprietarul nu poate fi eliminat.',
  'Only the owner can remove hosts': 'Doar proprietarul poate elimina gazde.',
  'Add a title': 'Adaugă un titlu.',
  'Add a start and end time': 'Adaugă ora de început și de sfârșit.',
  'The end time must be after the start': 'Ora de sfârșit trebuie să fie după cea de început.',
  'Activity not found': 'Activitatea nu a fost găsită.',
  'Join the event first': 'Intră mai întâi în eveniment.',
  'Join an event first': 'Intră mai întâi în eveniment.',
  'This activity was cancelled': 'Această activitate a fost anulată.',
  'No booking needed for this activity': 'Pentru această activitate nu e nevoie de rezervare.',
  'Update not found': 'Noutatea nu a fost găsită.',
  'Card not found': 'Cardul nu a fost găsit.',
  'Invalid file': 'Fișier nevalid.',
  'Upload the file first': 'Încarcă mai întâi fișierul.',
  'File not found': 'Fișierul nu a fost găsit.',
  'Chat is disabled': 'Chatul este dezactivat.',
  'Cannot chat with yourself': 'Nu poți conversa cu tine.',
  'User not found': 'Persoana nu a fost găsită.',
  'Add this user first and wait for them to accept': 'Adaugă mai întâi persoana și așteaptă să accepte.',
  'Only hosts and helpers can create groups': 'Doar gazdele și ajutoarele pot crea grupuri.',
  'Group needs a name': 'Grupul are nevoie de un nume.',
  'Group not found': 'Grupul nu a fost găsit.',
  'Conversation not found': 'Conversația nu a fost găsită.',
  'Write a message': 'Scrie un mesaj.',
  'Send up to 6 files at a time': 'Poți trimite cel mult 6 fișiere odată.',
  'Message not found': 'Mesajul nu a fost găsit.',
  'That is your own ID': 'Acesta este ID-ul tău.',
  'You are already connected': 'Sunteți deja conectați.',
  'No user with that chat ID': 'Nicio persoană cu acest ID de chat.',
  'Invite not found': 'Invitația nu a fost găsită.',
};

const RO_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [
    /^Your plan includes (\d+) events\./,
    (m) => `Planul tău include ${m[1]} evenimente. Șterge un eveniment vechi sau treci la un plan superior.`,
  ],
  [
    /^This plan includes (\d+) people per event\./,
    (m) => `Acest plan include ${m[1]} persoane per eveniment. Treci la un plan superior pentru mai multe.`,
  ],
  [/^Files can be up to (\d+) MB/, (m) => `Fișierele pot avea cel mult ${m[1]} MB.`],
  [
    /^This event has used its (\d+) MB of file storage\./,
    (m) => `Evenimentul a folosit cei ${m[1]} MB de spațiu. Șterge fișiere sau treci la un plan superior.`,
  ],
];

let current: Locale = 'en';

export function setErrorLocale(locale: Locale) {
  current = locale;
}

export function localizeServerError(message: string) {
  if (current !== 'ro') return message;
  const exact = RO[message];
  if (exact) return exact;
  for (const [pattern, build] of RO_PATTERNS) {
    const match = message.match(pattern);
    if (match) return build(match);
  }
  return message;
}
