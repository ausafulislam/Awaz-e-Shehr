import { en, type TranslationDictionary } from './en';
import { ur } from './ur';
import type { Language } from '@/types/awaz';

export const dictionaries: Record<Language, TranslationDictionary> = {
  en,
  ur,
};

export function getDictionary(language: Language): TranslationDictionary {
  return dictionaries[language] ?? en;
}

export type { TranslationDictionary };
