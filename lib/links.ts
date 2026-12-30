import * as Linking from 'expo-linking';

/** Only web, mail and phone links are ever opened; anything else (e.g. javascript:) is dropped. */
export function safeUrl(value: string | null | undefined) {
  const link = (value ?? '').trim();
  if (!link) return '';
  if (/^(https?:\/\/|mailto:|tel:)/i.test(link)) return link;
  if (/^[a-z][a-z0-9+.-]*:/i.test(link)) return '';
  return `https://${link}`;
}

export function telHref(phone: string) {
  const digits = phone.replace(/[^\d+]/g, '');
  return digits ? `tel:${digits}` : '';
}

export function openLink(value: string | null | undefined) {
  const url = safeUrl(value);
  if (url) Linking.openURL(url).catch(() => undefined);
}

/** Short label for a link: "maps.google.com". */
export function linkLabel(value: string) {
  return safeUrl(value)
    .replace(/^(https?:\/\/)?(www\.)?/i, '')
    .replace(/^(mailto:|tel:)/i, '')
    .split(/[/?#]/)[0];
}
