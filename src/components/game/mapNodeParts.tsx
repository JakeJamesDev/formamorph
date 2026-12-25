import { formatList } from '@/i18n/formatLocale';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Handle, Position, type Node } from '@xyflow/react';
import { EntitiesIcon } from '@/lib/elementIcons';
import { Tip } from '@/components/ui/tooltip';
import type { MapPlace } from '@/lib/mapRoster';

/** The node pieces the full Map and the Local Map share: what a box carries, its entity badge and arrow ends. */

export interface MapNodeData extends Record<string, unknown> {
  label: string;
  /** The box the player is standing in. */
  here: boolean;
  /** The names and unknown entries standing in this box. */
  entities?: MapPlace;
  /** Why the player may not travel here, as plain text. Absent when they may. */
  lockedLine?: string;
}

export type MapNode = Node<MapNodeData>;

/** Marked as the player's own: the box they are standing in. */
export const hereRing = 'border-primary ring-2 ring-primary';

/** The tip for a box's badge: the names on one line, the unknown count on the next. */
const entityTip = (t: TFunction<'play'>, { named, unknown }: MapPlace): string =>
  [formatList(named, 'unit'), unknown ? t(($) => $.play.locationMap.unknown, { count: unknown }) : ''].filter(Boolean).join('\n');

/** The entities in a box, on its top-right corner: the named count, then the unknown count marked "?". A part
 *  of zero is left out. The tip lists the names, then the unknowns. */
export const EntityCount = ({ place }: { place?: MapPlace }) => {
  const { t } = useTranslation('play');
  if (!place || (!place.named.length && !place.unknown)) return null;
  return (
    <Tip tip={entityTip(t, place)}>
      <span role="img" className="absolute -right-2 -top-2 z-10 flex items-center gap-0.5 rounded-full border bg-card px-1.5 text-meta text-muted-foreground shadow-sm">
        <EntitiesIcon className="h-3 w-3" aria-hidden="true" />
        {place.named.length > 0 && <span data-part="named">{place.named.length}</span>}
        {place.unknown > 0 && <span data-part="unknown">{place.named.length > 0 ? `+${place.unknown}?` : `${place.unknown}?`}</span>}
      </span>
    </Tip>
  );
};

/** Unseen ends xyflow needs before it draws an arrow; `FloatingEdge` ignores where they sit. */
export const ArrowEnds = () => (
  <>
    <Handle type="source" position={Position.Top} isConnectable={false} className="!pointer-events-none !opacity-0" />
    <Handle type="target" position={Position.Top} isConnectable={false} className="!pointer-events-none !opacity-0" />
  </>
);
