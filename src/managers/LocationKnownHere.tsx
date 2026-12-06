import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { DESTRUCTIVE_ROW_ACTION_HOVER } from '@/components/EditorRow';
import { Button } from '@/components/ui/button';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { Hint } from '@/components/ui/typography';
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SelectOptions } from '@/components/SelectOptions';
import { Tip } from '@/components/ui/tooltip';
import { knownHere, toggleKnownInPick } from '@/lib/entityPresence';
import { fieldFrame } from '@/lib/historyField';
import { i18n } from '@/i18n/instance';
import { cn } from '@/lib/utils';
import type { Entity, GameLocation } from '@/types';

/** The ⓘ body beside Known Here. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const knownHereInfo = (): string => i18n.t(($) => $.editor.locationKnownHere.knownHereInfo);

/** The Known Here section of a location's Presence tab: each entity known at this location through its Known In
 *  picks, with a remove button on this location's own picks, and a select that adds this location to another one's. */
export default function LocationKnownHere({ location, locations, entities, labelOf, locationLabel, onChange }: {
  location: GameLocation;
  locations: GameLocation[];
  /** The cast, in the order the tab lists it. */
  entities: Entity[];
  labelOf: (entity: Entity) => string;
  locationLabel: (id: string) => string;
  onChange: (next: Entity) => void;
}) {
  const { t } = useTranslation('editor');
  const rows = useMemo(() => knownHere(location.id, locations, entities), [location.id, locations, entities]);
  const addable = useMemo(() => {
    const known = new Set(rows.map((row) => row.entity.id));
    return entities.filter((e) => !e.customPersona && !known.has(e.id));
  }, [rows, entities]);

  return (
    <div className="space-y-2">
      <InfoLabel field={t(($) => $.editor.locationKnownHere.knownHere)} info={knownHereInfo()} />
      {rows.map(({ entity, via }) => {
        const label = labelOf(entity);
        return (
          // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
          <div key={entity.id} className="flex items-center gap-2 rounded-md border p-2" {...fieldFrame('entities', entity.id, 'knownIn')}>
            <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
            {via === null ? (
              <Tip tip={t(($) => $.editor.locationKnownHere.removeFromKnownHere, { name: label })}>
                <Button variant="ghost" size="icon" className={cn('h-8 w-8 shrink-0', DESTRUCTIVE_ROW_ACTION_HOVER)} onClick={() => onChange(toggleKnownInPick(entity, location.id))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </Tip>
            ) : (
              <Hint className="shrink-0">{t(($) => $.editor.locationKnownHere.knownIn, { location: locationLabel(via) })}</Hint>
            )}
          </div>
        );
      })}
      <div {...fieldFrame('knownHere')}>
        <Select
          value=""
          onValueChange={(id) => {
            const entity = addable.find((e) => e.id === id);
            if (entity) onChange(toggleKnownInPick(entity, location.id));
          }}
          disabled={addable.length === 0}
        >
          <SelectTrigger aria-label={t(($) => $.editor.locationKnownHere.makeKnownLabel)}>
            <SelectValue placeholder={t(($) => $.editor.locationKnownHere.makeKnownPlaceholder)} />
          </SelectTrigger>
          <SelectContent>
            <SelectOptions options={addable.map((e) => ({ value: e.id, label: labelOf(e) }))} />
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
