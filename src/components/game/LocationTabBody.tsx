import { useTranslation } from 'react-i18next';
import { useMemo, type ReactNode } from 'react';
import { LocateFixed } from 'lucide-react';
import { LockMark } from '@/components/game/LockLineText';
import { Button } from '@/components/ui/button';
import { Tip } from '@/components/ui/tooltip';
import { LocationIcon } from '@/lib/elementIcons';
import { effectiveDestinations } from '@/lib/locationGraph';
import { cn } from '@/lib/utils';
import type { Connection, GameLocation } from '@/types';

const identity = (text: string) => text;

/** One Connected Location of the place the Local Map frames. */
export interface LocalRow {
  id: string;
  name: string;
  /** The player stands here. */
  here: boolean;
  /** Why the player may not travel here; absent when they may. */
  lockedLine?: string;
}

/**
 * The Location tab's body: where the player is, its Player-Facing Description and the places a drawn
 * Connection leads to. Names arrive resolved; `resolveText` resolves the description.
 */
export function LocationTabBody({ location, locations, connections, resolveText = identity, past, disabled, onLocationClick, map, rows, onRowSelect, recenter }: {
  location: GameLocation | null | undefined;
  locations: GameLocation[];
  connections: Connection[];
  resolveText?: (text: string) => string;
  /** The location of a past turn: named, but not a place to travel from. */
  past?: boolean;
  /** Travel waits, as while a turn runs. */
  disabled?: boolean;
  onLocationClick?: () => void;
  /** The Local Map, in a running game. Given, the tab reads Current Location, map, list, description. */
  map?: ReactNode;
  /** The Connected Locations of the framed place, as rows. Given, they replace the text list. */
  rows?: LocalRow[];
  /** A click on a row. Absent, the rows are disabled. */
  onRowSelect?: (locationId: string) => void;
  /** Recenter, beside Current Location. */
  recenter?: { onClick: () => void; disabled: boolean };
}) {
  const { t } = useTranslation('play');
  // The drawn Connections leading out of here, named. Implicit travel is left out, so a world with no
  // Connections shows no section at all.
  const connectedNames = useMemo(() => {
    if (!location) return [];
    const names: string[] = [];
    for (const [id, via] of effectiveDestinations(location.id, locations, connections)) {
      if (via.via !== 'connection') continue;
      const name = locations.find((l) => l.id === id)?.name;
      if (name) names.push(name);
    }
    return names;
  }, [connections, locations, location]);

  const description = location && (
    <>
      <p className="font-semibold">{t(($) => $.play.locationTab.description)}</p>
      <p className="text-label">{resolveText(location.playerDescription || location.description || '')}</p>
    </>
  );
  const heading = <p className={cn('font-semibold', map === undefined && 'mt-4')}>{t(($) => $.play.locationTab.connected)}</p>;
  const connected = rows ? rows.length > 0 && (
    <>
      {heading}
      <ul className="text-label">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              aria-current={row.here ? 'location' : undefined}
              aria-disabled={row.lockedLine ? true : undefined}
              aria-description={row.lockedLine}
              disabled={!onRowSelect}
              onClick={() => onRowSelect?.(row.id)}
              className={cn(
                'flex h-9 w-full items-center gap-1.5 rounded-md px-2 text-left',
                row.lockedLine ? 'cursor-not-allowed text-muted-foreground' : 'hover:bg-accent hover:text-accent-foreground',
                row.here && 'bg-accent font-semibold',
              )}
            >
              {row.here && <LocationIcon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />}
              <span className="truncate">{row.name}</span>
              {row.lockedLine && <LockMark />}
              {row.lockedLine && <span className="truncate text-meta" aria-hidden="true">{row.lockedLine}</span>}
            </button>
          </li>
        ))}
      </ul>
    </>
  ) : connectedNames.length > 0 && (
    <>
      {heading}
      <ul className="list-disc list-inside text-label">
        {connectedNames.map((name, index) => (
          <li key={index}>{name}</li>
        ))}
      </ul>
    </>
  );

  return (
    <div className="p-2 flex flex-col gap-4">
      <div className="flex gap-2">
        <Button onClick={onLocationClick} disabled={past || disabled} className="min-w-0 flex-1">
          {past
            ? t(($) => $.play.locationTab.location, { name: location?.name || t(($) => $.play.locationTab.unknown) })
            : t(($) => $.play.locationTab.currentLocation, { name: location?.name || t(($) => $.play.locationTab.unknown) })}
        </Button>
        {recenter && (
          <Tip tip={t(($) => $.play.locationTab.recenter)}>
            <Button variant="outline" size="icon" onClick={recenter.onClick} disabled={recenter.disabled} className="shrink-0">
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Tip>
        )}
      </div>
      {map}
      {map === undefined ? (
        location && (
          <div className="space-y-2">
            {description}
            {connected}
          </div>
        )
      ) : (
        <>
          {connected && <div className="space-y-2">{connected}</div>}
          {description && <div className="space-y-2">{description}</div>}
        </>
      )}
    </div>
  );
}
