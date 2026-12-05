import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Hint, Meta } from '@/components/ui/typography';
import { rollupBreakdown } from '@/lib/hostedAi/breakdownRollup';

/** Where this week's Formamorph AI use went: seven groups by percent, with a large single prompt named under its group. */
export function HostedBreakdown({ breakdown, threshold }: { breakdown: Record<string, number>; threshold: number | null }) {
  const { t } = useTranslation('game');
  const rollup = useMemo(() => rollupBreakdown(breakdown, threshold), [breakdown, threshold]);

  if (rollup.empty) return <Hint data-hosted-breakdown="empty">{t(($) => $.game.hostedBreakdown.empty)}</Hint>;

  return (
    <ul className="flex w-full flex-col gap-2" aria-label={t(($) => $.game.hostedBreakdown.listLabel)} data-hosted-breakdown>
      {rollup.groups.map((group) => (
        <li key={group.id} className="flex flex-col gap-1" data-breakdown-group={group.id}>
          <div className="flex items-baseline justify-between gap-3">
            <span>{group.label}</span>
            <span className="tabular-nums">{t(($) => $.game.hostedBreakdown.percent, { percent: group.percent })}</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className="h-full rounded-full bg-primary" style={{ width: `${group.percent}%` }} />
          </div>
          {group.prompts.length > 0 && (
            <ul className="flex flex-col gap-0.5 pl-4">
              {group.prompts.map((prompt) => (
                <li key={prompt.type} className="flex items-baseline justify-between gap-3" data-breakdown-prompt={prompt.type}>
                  <Meta>{prompt.label}</Meta>
                  <Meta className="tabular-nums">{t(($) => $.game.hostedBreakdown.percent, { percent: prompt.percent })}</Meta>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
