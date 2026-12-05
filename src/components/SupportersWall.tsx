import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { PATREON_PAGE_URL } from '@/components/PatreonSection';
import { SupporterBadge } from '@/components/SupporterBadge';
import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { Hint } from '@/components/ui/typography';
import { SUPPORTER_NAME_STYLES, supporterTenureTip } from '@/lib/supporterFlair';
import { cn } from '@/lib/utils';
import { PatreonService, type Supporter } from '@/services/PatreonService';
import type { SupporterTier } from '@/types';

/** The line that thanks the people on the wall. Each host places it. */
// eslint-disable-next-line react-refresh/only-export-components -- the wall's copy stays beside the wall; a reload costs nothing here
export const supportersThanks = (): string => i18n.t(($) => $.shared.supportersWall.thanks);

type State =
  | { status: 'loading' }
  | { status: 'ready'; supporters: Supporter[] }
  | { status: 'failed'; error: string };

/** The sections in display order. The server sends the rows already sorted; the wall only splits them. */
const sections: SupporterTier[] = ['supporter_top', 'supporter_plus', 'supporter'];

interface SupportersWallProps {
  /** Draws one name as a single element, so the host decides what selecting it does. */
  renderName: (supporter: Supporter, className: string) => ReactElement;
  /** Where the rows come from. A dev route swaps in a canned wall. */
  load?: () => Promise<Supporter[]>;
}

/**
 * The Supporters wall: every linked supporter who keeps the flair on.
 *
 * It loads when it mounts and keeps nothing, so a host that unmounts it reads the wall again next time.
 * It imports no context, because the account site renders it too.
 */
export function SupportersWall({ renderName, load = PatreonService.getSupporters }: SupportersWallProps) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { t } = useTranslation('shared');

  useEffect(() => {
    let canceled = false;
    load()
      .then((supporters) => { if (!canceled) setState({ status: 'ready', supporters }); })
      .catch((error: unknown) => {
        if (!canceled) setState({ status: 'failed', error: error instanceof Error ? error.message : String(error) });
      });
    return () => { canceled = true; };
  }, [attempt, load]);

  if (state.status === 'loading') {
    return <Hint>{t(($) => $.shared.supportersWall.loading)}</Hint>;
  }

  if (state.status === 'failed') {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-label text-destructive">{state.error}</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setState({ status: 'loading' });
            setAttempt((current) => current + 1);
          }}
        >
          {t(($) => $.shared.supportersWall.tryAgain)}
        </Button>
      </div>
    );
  }

  if (state.supporters.length === 0) {
    return (
      <p className="text-body text-muted-foreground">
        {t(($) => $.shared.supportersWall.none)}{' '}
        <a
          href={PATREON_PAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary hover:underline"
        >
          {t(($) => $.shared.supportersWall.becomeSupporter)}
        </a>
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {sections.map((tier) => {
        const rows = state.supporters.filter((row) => row.tier === tier);
        if (rows.length === 0) return null;

        return (
          <section key={tier} aria-labelledby={`supporters-${tier}`} className="space-y-3">
            <h2 id={`supporters-${tier}`}>
              <SupporterBadge tier={tier} size="lg" />
            </h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-x-4 gap-y-3">
              {rows.map((row) => (
                <li key={row.id} className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    username={row.username}
                    avatarUrl={row.avatarUrl}
                    supporter={{ tier: row.tier, since: row.since }}
                    size="md"
                  />
                  <Tip tip={supporterTenureTip(row.since)} labelsChild={false}>
                    {renderName(row, cn('truncate rounded-sm underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', SUPPORTER_NAME_STYLES[row.tier]))}
                  </Tip>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
