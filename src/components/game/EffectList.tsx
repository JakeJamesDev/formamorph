import { Meta } from '@/components/ui/typography';
import { formatTimeLeft } from '@/lib/gameClock';
import type { TimedEffectView } from '@/lib/inventory';

/** The Effects one holder is under, each with what it moves and the time left. The player's and an entity's panels share it. */
export function EffectList({ rows, resolveText }: { rows: readonly TimedEffectView[]; resolveText: (text: string) => string }) {
  return (
    <ul aria-label="Effects">
      {rows.map((view) => (
        <li key={view.key} className="flex min-h-9 items-center gap-2 rounded-md px-2 py-1">
          <div className="min-w-0 flex-1">
            <p className="truncate text-label">{view.itemName === null ? 'An item' : resolveText(view.itemName)}</p>
            {view.effect && <Meta as="p">{resolveText(view.effect)}</Meta>}
          </div>
          <Meta className="shrink-0">{view.hoursLeft === null ? 'Permanent' : `${formatTimeLeft(view.hoursLeft)} left`}</Meta>
        </li>
      ))}
    </ul>
  );
}
