import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import CorrectionService from '@/services/CorrectionService';
import type { CorrectionCredits } from '@/types';

/** The credits read: still loading, the lists that hold a name, or failed. */
export type CreditsRead =
  | { status: 'loading' }
  | { status: 'ready'; lists: CorrectionCredits[] }
  | { status: 'failed' };

/** Reads every language's credits list once `enabled`; a language with no name is left out. */
export function useCorrectionCredits(enabled: boolean): CreditsRead {
  const [read, setRead] = useState<CreditsRead>({ status: 'loading' });
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    setRead({ status: 'loading' });
    (async () => {
      // Only languages the server named, so a body of another shape never reads as a list.
      const languages = (await CorrectionService.languages()).map((item) => item.language).filter((code) => typeof code === 'string' && code !== '');
      const lists = await Promise.all(languages.map(async (language) => ({ language, names: await CorrectionService.credits(language) })));
      return lists.filter((list) => list.names.length > 0);
    })().then(
      (lists) => { if (current) setRead({ status: 'ready', lists }); },
      () => { if (current) setRead({ status: 'failed' }); },
    );
    return () => { current = false; };
  }, [enabled]);
  return read;
}

/** A language's name in the reader's language, or its code when the browser has none. */
function useLanguageName() {
  const { i18n } = useTranslation();
  return (code: string) => {
    try {
      return new Intl.DisplayNames([i18n.language], { type: 'language' }).of(code) ?? code;
    } catch {
      return code;
    }
  };
}

/** The usernames per language, each under its language's name. */
export function CorrectionCreditsList({ lists }: { lists: CorrectionCredits[] }) {
  const languageName = useLanguageName();
  return (
    <div data-correction-credits className="space-y-4">
      {lists.map((list) => (
        <section key={list.language} data-credits-language={list.language} className="space-y-1">
          <h3 className="text-label font-semibold">{languageName(list.language)}</h3>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-body">
            {list.names.map((name) => <li key={name} data-credit-name={name}>{name}</li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}
