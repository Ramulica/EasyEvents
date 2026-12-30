import type { Participant } from './types';

export function formatStay(
  person: Pick<Participant, 'stayPlace' | 'stayArea' | 'stayRoom' | 'stayNotes'>
) {
  return [person.stayPlace, person.stayArea, person.stayRoom].map((part) => part.trim()).filter(Boolean).join(' · ');
}

export function mapsHref(mapUrl: string, address: string) {
  const link = mapUrl.trim();
  if (link) return /^https?:\/\//i.test(link) ? link : `https://${link}`;
  const query = address.trim();
  if (!query) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
