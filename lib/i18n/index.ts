import { en, type TranslationTree } from './en';
import { ro } from './ro';

export type Locale = 'en' | 'ro';

export const locales: Locale[] = ['en', 'ro'];

export const dictionaries: Record<Locale, TranslationTree> = { en, ro };

type Leaves<T, P extends string = ''> = T extends string
  ? P
  : {
      [K in keyof T & string]: Leaves<T[K], P extends '' ? K : `${P}.${K}`>;
    }[keyof T & string];

export type TranslationKey = Leaves<TranslationTree>;

export function translate(
  dict: TranslationTree,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  const parts = key.split('.');
  let node: unknown = dict;
  for (const part of parts) {
    if (node && typeof node === 'object' && part in node) {
      node = (node as Record<string, unknown>)[part];
    } else {
      return key;
    }
  }
  if (typeof node !== 'string') return key;
  if (!vars) return node;
  return node.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(vars[name] ?? ''));
}

export { en, ro };
