import { useTranslation } from 'react-i18next';
import { supportersThanks, SupportersWall } from '@/components/SupportersWall';
import { usernameProfilePath } from '@/lib/usernameRule';
import { SiteLayout } from '../components/SiteLayout';

/** The Supporters wall at `formamorph.ai/supporters`. Open to anyone; a name links to its profile page. */
export function SupportersPage() {
  const { t } = useTranslation('site');
  return (
    <SiteLayout title={t(($) => $.site.supporters.title)} subtitle={supportersThanks()} width="page">
      <SupportersWall
        renderName={(supporter, className) => (
          <a href={usernameProfilePath(supporter.username)} className={className}>{supporter.username}</a>
        )}
      />
    </SiteLayout>
  );
}
