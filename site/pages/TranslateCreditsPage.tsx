import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { CorrectionCreditsList, useCorrectionCredits } from '@/components/corrections/CorrectionCredits';
import { SiteLayout } from '../components/SiteLayout';

/** The people who corrected Formamorph's text and chose to be named, per language, at `formamorph.ai/translate/credits`. */
export function TranslateCreditsPage() {
  const { t } = useTranslation('site');
  const credits = useCorrectionCredits(true);
  useEffect(() => { document.title = t(($) => $.site.translateCredits.tabTitle); }, [t]);

  return (
    <SiteLayout title={t(($) => $.site.translateCredits.title)} subtitle={t(($) => $.site.translateCredits.intro)} width="page">
      {credits.status === 'loading' ? (
        <p className="text-label text-muted-foreground">{t(($) => $.site.translateCredits.loading)}</p>
      ) : credits.status === 'failed' ? (
        <p role="alert" className="text-label text-destructive">{t(($) => $.site.translateCredits.failed)}</p>
      ) : credits.lists.length === 0 ? (
        <p className="text-label text-muted-foreground">{t(($) => $.site.translateCredits.empty)}</p>
      ) : (
        <CorrectionCreditsList lists={credits.lists} />
      )}
    </SiteLayout>
  );
}
