import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CorrectionsScreen, type CorrectionsTab } from '@/components/corrections/CorrectionsScreen';
import AuthService from '@/services/AuthService';
import { leaveTo } from '../leaveSite';
import { signInTo } from '../nextPath';
import { navigateSite } from '../router';
import { SiteLayout } from '../components/SiteLayout';

/** The address of each tab. */
export const TRANSLATE_PATHS: Record<CorrectionsTab, string> = { strings: '/translate', mine: '/translate/mine', review: '/translate/review' };

/** The tab an address opens on. */
export const translateTab = (pathname: string): CorrectionsTab =>
  pathname === TRANSLATE_PATHS.mine ? 'mine' : pathname === TRANSLATE_PATHS.review ? 'review' : 'strings';

/** Every text of Formamorph to correct, and the reader's own corrections, on formamorph.ai. */
export function TranslatePage({ pathname }: { pathname: string }) {
  const { t } = useTranslation('site');
  const [token, setToken] = useState(AuthService.token);
  useEffect(() => AuthService.onSessionChanged(() => setToken(AuthService.token)), []);
  useEffect(() => { document.title = t(($) => $.site.translate.tabTitle); }, [t]);

  const tab = translateTab(pathname);
  const changeTab = useCallback((next: CorrectionsTab) => navigateSite(TRANSLATE_PATHS[next]), []);
  // A sign-in is its own page, so the reader comes back to the tab they left.
  const signIn = useCallback(() => leaveTo(signInTo(TRANSLATE_PATHS[tab])), [tab]);

  return (
    <SiteLayout surface>
      <div className="mx-auto flex h-[calc(100dvh-8rem)] min-h-[36rem] w-full max-w-[1100px] flex-col px-4 py-6 sm:px-6">
        <h1 className="text-display font-semibold tracking-tight">{t(($) => $.site.translate.title)}</h1>
        <p className="mb-4 mt-2 text-body text-muted-foreground">{t(($) => $.site.translate.intro)}</p>
        {/* A session change starts the screen again, so a sign-out reads as a guest at once. */}
        <CorrectionsScreen key={token ?? 'guest'} tab={tab} onTabChange={changeTab} onSignIn={signIn} />
      </div>
    </SiteLayout>
  );
}
