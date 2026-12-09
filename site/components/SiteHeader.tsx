import { useTranslation } from 'react-i18next';
import { ThemeProvider } from '@/components/theme-provider';
import { SITE_UI_LANGUAGES } from '@/i18n/siteStart';
import { SiteAccountControls } from './SiteAccountControls';
import { SiteLanguageMenu } from './SiteLanguageMenu';
import { landingRootOf } from '../landingRoot';
import { underPath, useSiteLocation } from '../router';

/** The wordmark's goo filters: the large hero mark rounds more than the small header mark, which stays sharp. */
const GOO_FILTERS = [{ id: 'fm-goo', blur: 2.4 }, { id: 'fm-goo-sm', blur: 0.7 }];

/** One header for the landing, policy, account, and community pages. `staticPage` marks a page that keeps its own language. */
export function SiteHeader({ staticPage = false }: { staticPage?: boolean }) {
  const { t } = useTranslation('site');
  const { pathname } = useSiteLocation();
  const landingRoot = landingRootOf(pathname, SITE_UI_LANGUAGES);
  const communityActive = underPath(pathname, '/community');
  const feedbackActive = underPath(pathname, '/feedback');
  return (
    <header className="fm-site-header">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        {GOO_FILTERS.map(({ id, blur }) => (
          <filter key={id} id={id}>
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="b" />
            <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" result="g" />
            <feComposite in="SourceGraphic" in2="g" operator="atop" />
          </filter>
        ))}
      </svg>
      <div className="fm-header-inner">
        <a className="fm-brand" href={landingRoot ?? '/'} aria-label="Formamorph">
          <img src="/site/icon.png" width={32} height={32} alt="" />
          {/* eslint-disable-next-line i18next/no-literal-string -- the brand wordmark, split into styled letters */}
          <span className="fm-wordmark" aria-hidden="true">Forma<i><b>m</b><b>o</b><b>r</b><b>p</b><b>h</b></i></span>
        </a>
        <nav className="fm-primary-nav" aria-label={t(($) => $.site.header.mainNavigation)}>
          <a href="/community" aria-current={communityActive ? 'page' : undefined}>{t(($) => $.site.header.community)}</a>
          <a href="/feedback" aria-current={feedbackActive ? 'page' : undefined}>{t(($) => $.site.header.feedback)}</a>
        </nav>
        <div className="fm-header-end">
          <SiteLanguageMenu page={landingRoot ? 'landing' : staticPage ? 'static' : 'account'} />
          <div className="fm-account"><ThemeProvider><SiteAccountControls signInPath={landingRoot ? `/login?next=${landingRoot}` : '/login'} /></ThemeProvider></div>
        </div>
      </div>
    </header>
  );
}
