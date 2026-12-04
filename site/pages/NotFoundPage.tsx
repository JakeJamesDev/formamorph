import { useTranslation } from 'react-i18next';
import { SiteLayout } from '../components/SiteLayout';

/** The one page for anything this entry does not serve. */
export function NotFoundPage() {
  const { t } = useTranslation('site');
  return (
    <SiteLayout title={t(($) => $.site.notFound.title)}>
      <p className="text-body text-muted-foreground">
        That page is not here. <a className="text-primary hover:underline" href="/">Back to the start</a>.
      </p>
    </SiteLayout>
  );
}
