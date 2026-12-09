import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Globe } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { languageOwnName, saveUiLanguage, setUiLanguage, SITE_UI_LANGUAGES } from '@/i18n/siteLanguage';
import { ENGLISH } from '@/i18n/siteStart';

/** Where a pick goes: a landing page opens that language's page, another static page only saves it, an account page switches in place. */
export type LanguageMenuPage = 'landing' | 'static' | 'account';

const landingRootFor = (tag: string) => (tag === ENGLISH ? '/' : `/${tag}/`);

/** The header's language menu, each language in its own name. Hidden while only English ships. */
export function SiteLanguageMenu({ page }: { page: LanguageMenuPage }) {
  const { t, i18n } = useTranslation('site');
  const [open, setOpen] = useState(false);
  // A static page keeps its own language, so a saved pick shows here alone.
  const [saved, setSaved] = useState<string | null>(null);
  if (SITE_UI_LANGUAGES.length < 2) return null;
  const current = saved ?? i18n.resolvedLanguage ?? ENGLISH;

  const pick = (tag: string) => {
    setOpen(false);
    if (page === 'account') {
      void setUiLanguage(tag, SITE_UI_LANGUAGES);
      return;
    }
    saveUiLanguage(tag);
    if (page === 'static') setSaved(tag);
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className="fm-language-button">
          <Globe aria-hidden="true" />
          <span className="fm-sr-only">{t(($) => $.site.header.language)}</span>
          <span className="fm-language-name" lang={current}>{languageOwnName(current)}</span>
          <ChevronDown className="fm-language-chevron" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal><Popover.Content align="end" sideOffset={8} collisionPadding={12} className="fm-account-menu fm-language-menu" aria-label={t(($) => $.site.header.language)}>
        <ul>
          {SITE_UI_LANGUAGES.map((tag) => {
            const isCurrent = tag === current;
            const body = <><span lang={tag}>{languageOwnName(tag)}</span>{isCurrent && <Check aria-hidden="true" />}</>;
            return (
              <li key={tag}>
                {page === 'landing'
                  ? <a href={landingRootFor(tag)} hrefLang={tag} className="fm-menu-item" aria-current={isCurrent ? 'page' : undefined} onClick={() => pick(tag)}>{body}</a>
                  : <button type="button" className="fm-menu-item" aria-current={isCurrent ? 'true' : undefined} onClick={() => pick(tag)}>{body}</button>}
              </li>
            );
          })}
        </ul>
      </Popover.Content></Popover.Portal>
    </Popover.Root>
  );
}
