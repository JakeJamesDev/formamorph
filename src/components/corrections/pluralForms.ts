import { useTranslation } from 'react-i18next';
import type { CorrectionEntry } from '@/types';

/** The CLDR plural categories, in the order every form list uses. */
export const pluralOrder: readonly Intl.LDMLPluralRule[] = ['zero', 'one', 'two', 'few', 'many', 'other'];

const ORDER: readonly string[] = pluralOrder;

const byCldrOrder = (forms: string[]): string[] => [...forms].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

/** The plural forms a language needs, as i18next uses them at runtime. Falls back to English's forms. */
export function pluralFormsOf(language: string, english: CorrectionEntry): string[] {
  try {
    return byCldrOrder(new Intl.PluralRules(language).resolvedOptions().pluralCategories);
  } catch {
    return byCldrOrder(Object.keys(english.forms ?? {}));
  }
}

/** The forms an entry holds, in CLDR order. */
export const formsOf = (entry: CorrectionEntry): string[] => byCldrOrder(Object.keys(entry.forms ?? {}));

/** The label of one plural form. */
export function useFormLabel(): (form: string) => string {
  const { t } = useTranslation('shared');
  return (form) => {
    switch (form) {
      case 'zero': return t(($) => $.shared.corrections.form.zero);
      case 'one': return t(($) => $.shared.corrections.form.one);
      case 'two': return t(($) => $.shared.corrections.form.two);
      case 'few': return t(($) => $.shared.corrections.form.few);
      case 'many': return t(($) => $.shared.corrections.form.many);
      case 'other': return t(($) => $.shared.corrections.form.other);
      default: return form;
    }
  };
}
