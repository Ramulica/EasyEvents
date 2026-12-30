import type { Ionicons } from '@expo/vector-icons';

import type { TranslationKey } from './i18n';
import type { ThemeColors } from './theme';

export type IconName = keyof typeof Ionicons.glyphMap;

/** Which theme colour a category uses, so it follows light and dark mode. */
export type Tone = 'ocean' | 'aqua' | 'coral' | 'warning' | 'success' | 'danger';

export type CategoryMeta = {
  id: string;
  icon: IconName;
  label: TranslationKey;
  tone: Tone;
};

export const ACTIVITY_CATEGORIES: CategoryMeta[] = [
  { id: 'general', icon: 'sparkles-outline', label: 'category.general', tone: 'ocean' },
  { id: 'food', icon: 'restaurant-outline', label: 'category.food', tone: 'coral' },
  { id: 'outdoor', icon: 'trail-sign-outline', label: 'category.outdoor', tone: 'success' },
  { id: 'water', icon: 'boat-outline', label: 'category.water', tone: 'aqua' },
  { id: 'sport', icon: 'football-outline', label: 'category.sport', tone: 'warning' },
  { id: 'workshop', icon: 'construct-outline', label: 'category.workshop', tone: 'ocean' },
  { id: 'social', icon: 'people-outline', label: 'category.social', tone: 'coral' },
  { id: 'music', icon: 'musical-notes-outline', label: 'category.music', tone: 'aqua' },
  { id: 'travel', icon: 'bus-outline', label: 'category.travel', tone: 'warning' },
  { id: 'wellness', icon: 'leaf-outline', label: 'category.wellness', tone: 'success' },
];

export const INFO_CATEGORIES: CategoryMeta[] = [
  { id: 'general', icon: 'information-circle-outline', label: 'infoCategory.general', tone: 'ocean' },
  { id: 'schedule', icon: 'time-outline', label: 'infoCategory.schedule', tone: 'aqua' },
  { id: 'venue', icon: 'location-outline', label: 'infoCategory.venue', tone: 'coral' },
  { id: 'transport', icon: 'bus-outline', label: 'infoCategory.transport', tone: 'warning' },
  { id: 'food', icon: 'restaurant-outline', label: 'infoCategory.food', tone: 'coral' },
  { id: 'stay', icon: 'bed-outline', label: 'infoCategory.stay', tone: 'ocean' },
  { id: 'packing', icon: 'briefcase-outline', label: 'infoCategory.packing', tone: 'success' },
  { id: 'rules', icon: 'clipboard-outline', label: 'infoCategory.rules', tone: 'ocean' },
  { id: 'safety', icon: 'medkit-outline', label: 'infoCategory.safety', tone: 'danger' },
  { id: 'wifi', icon: 'wifi-outline', label: 'infoCategory.wifi', tone: 'aqua' },
  { id: 'contacts', icon: 'call-outline', label: 'infoCategory.contacts', tone: 'success' },
  { id: 'documents', icon: 'document-text-outline', label: 'infoCategory.documents', tone: 'warning' },
];

export function activityCategory(id: string | null | undefined) {
  return ACTIVITY_CATEGORIES.find((c) => c.id === id) ?? ACTIVITY_CATEGORIES[0];
}

export function infoCategory(id: string | null | undefined) {
  return INFO_CATEGORIES.find((c) => c.id === id) ?? INFO_CATEGORIES[0];
}

export function toneColor(colors: ThemeColors, tone: Tone) {
  return colors[tone];
}

/** Soft background that sits behind a tone-coloured icon. */
export function toneSoft(colors: ThemeColors, tone: Tone) {
  return tone === 'coral' || tone === 'warning' || tone === 'danger' ? colors.coralSoft : colors.aquaSoft;
}
