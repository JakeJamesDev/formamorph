import { lazy, Suspense, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { AccountPage } from './pages/AccountPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OwnProfilePage } from './pages/OwnProfilePage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { RenamePage } from './pages/RenamePage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SupportersPage } from './pages/SupportersPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { profileUsername, underPath, useSiteLocation } from './router';

// Community stays out of lightweight account routes until its own chunk is requested.
const CommunityPage = lazy(async () => {
  const module = await import('./pages/CommunityPage');
  return { default: module.CommunityPage };
});

// Feedback carries the app's feedback components, so it is its own chunk too.
const FeedbackPage = lazy(async () => {
  const module = await import('./pages/FeedbackPage');
  return { default: module.FeedbackPage };
});

// The corrections screen carries the shared correction components, so it is its own chunk too.
const TranslatePage = lazy(async () => {
  const module = await import('./pages/TranslatePage');
  return { default: module.TranslatePage };
});
const TranslateCreditsPage = lazy(async () => {
  const module = await import('./pages/TranslateCreditsPage');
  return { default: module.TranslateCreditsPage };
});

/** Every fixed path this entry serves, and the tab title that goes with it. */
const ROUTES = {
  '/login': { title: (t: TFunction<'site'>) => t(($) => $.site.tabTitles.signIn), page: LoginPage },
  '/register': { title: (t: TFunction<'site'>) => t(($) => $.site.tabTitles.register), page: RegisterPage },
  '/reset-password': { title: (t: TFunction<'site'>) => t(($) => $.site.tabTitles.resetPassword), page: ResetPasswordPage },
  '/profile': { title: (t: TFunction<'site'>) => t(($) => $.site.tabTitles.profile), page: OwnProfilePage },
  '/rename': { title: (t: TFunction<'site'>) => t(($) => $.site.tabTitles.rename), page: RenamePage },
  '/account': { title: (t: TFunction<'site'>) => t(($) => $.site.tabTitles.account), page: AccountPage },
  '/supporters': { title: (t: TFunction<'site'>) => t(($) => $.site.tabTitles.supporters), page: SupportersPage },
  '/verify-email': { title: (t: TFunction<'site'>) => t(($) => $.site.tabTitles.verifyEmail), page: VerifyEmailPage },
} as const;

/** A trailing slash is the same route. Live, the hosting rules redirect it away before the page loads;
 *  the dev server serves it straight through, so the entry has to read it as the same path. */
const normalize = (pathname: string) =>
  pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

export function App() {
  const { i18n } = useTranslation('site');
  const { pathname } = useSiteLocation();
  const path = normalize(pathname);
  const community = underPath(path, '/community');
  const feedback = underPath(path, '/feedback');
  const translate = path === '/translate' || path === '/translate/mine' || path === '/translate/review';
  const translateCredits = path === '/translate/credits';

  const fixed = ROUTES[path as keyof typeof ROUTES];
  const username = fixed ? null : profileUsername(path);

  // The document is one file for every route, so its title is set here rather than in the markup. A
  // profile is the exception: it names an account that may turn out not to exist, so it titles itself
  // once the server has answered and this leaves it the plain name until then.
  useEffect(() => {
    // The corrections pages title themselves from the catalog.
    if (translate || translateCredits) return;
    const t = i18n.getFixedT(null, 'site');
    document.title = community ? t(($) => $.site.tabTitles.community)
      : feedback ? t(($) => $.site.tabTitles.feedback)
        : fixed?.title(t) ?? 'Formamorph';
    // The language is read so the tab title follows a UI Language change.
  }, [community, feedback, translate, translateCredits, fixed, i18n, i18n.language]);

  if (community) return <Suspense fallback={null}><CommunityPage /></Suspense>;
  if (feedback) return <Suspense fallback={null}><FeedbackPage /></Suspense>;
  if (translate) return <Suspense fallback={null}><TranslatePage pathname={path} /></Suspense>;
  if (translateCredits) return <Suspense fallback={null}><TranslateCreditsPage /></Suspense>;

  if (fixed) {
    const Page = fixed.page;
    return <Page />;
  }
  if (username) return <ProfilePage username={username} />;

  return <NotFoundPage />;
}
