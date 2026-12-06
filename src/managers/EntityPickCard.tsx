import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Maximize2, Megaphone, X } from 'lucide-react';
import { LocationIcon } from '@/lib/elementIcons';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tip } from '@/components/ui/tooltip';
import { Hint } from '@/components/ui/typography';
import { cn } from '@/lib/utils';
import { knownInOf } from '@/lib/entityPresence';
import { isGeneric } from '@/lib/entityKind';
import type { PickMode } from '@/lib/entityPicking';
import {
  PICK_MODE_HELP, PICKED_IN_FULL_SCREEN_HELP, ROUTINE_MAP_HELP, type KnownInChoice,
} from '@/lib/entityPresenceCopy';
import { KnownInField } from '@/managers/KnownInField';
import PersonaPresenceHint from '@/managers/PersonaPresenceHint';
import { RoutineTab } from '@/managers/routine/RoutineTab';
import { holdsStartList } from '@/lib/customPersona';
import type { Entity } from '@/types';

/** The entity the canvas is picking for, and what a click on a location writes. */
export interface PickState {
  entityId: string;
  mode: PickMode;
  /** Picked Locations is chosen with no pick yet: nothing is stored until the first click on the canvas. */
  pickedPending?: true;
}

const MODES = [
  { value: 'locations', get label() { return i18n.t(($) => $.editor.entityPickCard.routine); }, Icon: LocationIcon },
  { value: 'knownIn', get label() { return i18n.t(($) => $.editor.entityPickCard.knownIn); }, Icon: Megaphone },
] as const;

const knownInChoiceOf = (entity: Entity, pickedPending: boolean): KnownInChoice => {
  const knownIn = knownInOf(entity);
  return Array.isArray(knownIn) || pickedPending ? 'picked' : knownIn;
};

/**
 * The full-screen canvas's entity card: which entity the canvas picks for, what a click writes, and that
 * entity's Known In.
 */
export default function EntityPickCard({
  entities, entityLabel, picking, onPickingChange, onChange,
}: {
  entities: Entity[];
  entityLabel: (entity: Entity) => string;
  picking: PickState | null;
  onPickingChange: (next: PickState | null) => void;
  onChange: (next: Entity) => void;
}) {
  const { t } = useTranslation('editor');
  const entity = picking ? entities.find((e) => e.id === picking.entityId) : undefined;
  return (
    <div data-testid="entity-pick-card" className="space-y-3 rounded-md border bg-card p-3 shadow-md">
      <div className="flex items-center gap-1">
        <Select
          value={entity?.id ?? ''}
          onValueChange={(id) => onPickingChange({ entityId: id, mode: picking?.mode ?? 'locations' })}
        >
          <SelectTrigger aria-label={t(($) => $.editor.entityPickCard.entity)} className="min-w-0 flex-1">
            <SelectValue placeholder={t(($) => $.editor.entityPickCard.chooseEntity)} />
          </SelectTrigger>
          <SelectContent>
            {entities.map((e) => <SelectItem key={e.id} value={e.id}>{entityLabel(e)}</SelectItem>)}
          </SelectContent>
        </Select>
        {entity && (
          <Tip tip={t(($) => $.editor.entityPickCard.closeEntity)}>
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => onPickingChange(null)}>
              <X className="h-5 w-5" />
            </Button>
          </Tip>
        )}
      </div>
      {entity && <EntityPickBody entity={entity} picking={picking} onPickingChange={onPickingChange} onChange={onChange} />}
    </div>
  );
}

/** The mode hint; beside the panel a canvas click selects the location, so none says to click one. */
function ModeHint({ entity, mode, pickedPending, besidePanel, onEditFullScreen }: {
  entity: Entity;
  mode: PickMode;
  pickedPending: boolean;
  besidePanel: boolean;
  onEditFullScreen?: () => void;
}) {
  const { t } = useTranslation('editor');
  if (mode === 'locations') {
    if (besidePanel) return <Hint>{ROUTINE_MAP_HELP}</Hint>;
    const clicks = isGeneric(entity) || holdsStartList(entity);
    // Both lines share one cell, so a Placement choice moves nothing.
    return (
      <div className="grid">
        <Hint className={cn('col-start-1 row-start-1', !clicks && 'invisible')}>{PICK_MODE_HELP.locations}</Hint>
        <Hint className={cn('col-start-1 row-start-1', clicks && 'invisible')}>{ROUTINE_MAP_HELP}</Hint>
      </div>
    );
  }
  if (!besidePanel) return <Hint>{PICK_MODE_HELP.knownIn}</Hint>;
  // Outside Picked Locations the row keeps its space, so a Known In choice moves nothing.
  const picked = knownInChoiceOf(entity, pickedPending) === 'picked';
  return (
    <div className={cn('flex items-center gap-2', !picked && 'invisible')}>
      <Hint className="min-w-0 flex-1">{PICKED_IN_FULL_SCREEN_HELP}</Hint>
      {onEditFullScreen && (
        <Button variant="secondary" size="xs" className="shrink-0 gap-1.5" onClick={onEditFullScreen}>
          <Maximize2 className="h-4 w-4" aria-hidden />
          {t(($) => $.editor.entityPickCard.editFullScreen)}
        </Button>
      )}
    </div>
  );
}

/** The entity card's body for one entity: the mode switch, the hint, and the Routine editor or Known In. */
export function EntityPickBody({ entity, picking, onPickingChange, onChange, hereMark, onEditFullScreen }: {
  entity: Entity;
  /** The location whose Presence tab hosts the body: the Routine editor marks what names it. */
  hereMark?: string;
  picking: PickState | null;
  onPickingChange: (next: PickState | null) => void;
  onChange: (next: Entity) => void;
  /** Beside the panel: opens the Locations Canvas in full screen with this pick. */
  onEditFullScreen?: () => void;
}) {
  const { t } = useTranslation('editor');
  const mode = picking?.mode ?? 'locations';
  const persona = holdsStartList(entity);
  return (
    <>
      {!persona && (
        <ToggleGroup
          type="single"
          className="grid w-full grid-cols-2"
          value={mode}
          aria-label={t(($) => $.editor.entityPickCard.pickMode)}
          // A single group clears its value when the active item is clicked again; one mode is always on.
          onValueChange={(v) => { if (v) onPickingChange({ entityId: entity.id, mode: v as PickMode }); }}
        >
          {MODES.map(({ value, label, Icon }) => (
            <ToggleGroupItem key={value} value={value} className="gap-1.5">
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}
      <ModeHint
        entity={entity}
        mode={mode}
        pickedPending={!!picking?.pickedPending}
        besidePanel={hereMark !== undefined}
        onEditFullScreen={onEditFullScreen}
      />
      {persona && <PersonaPresenceHint />}
      {!persona && mode === 'locations' && <RoutineTab entity={entity} onChange={onChange} hereMark={hereMark} />}
      {!persona && mode === 'knownIn' && (
        <KnownInField
          key={entity.id}
          entity={entity}
          pickedPending={!!picking?.pickedPending}
          onPickedPendingChange={(pending) => onPickingChange({ entityId: entity.id, mode: 'knownIn', ...(pending ? { pickedPending: true } : {}) })}
          onChange={onChange}
        />
      )}
    </>
  );
}
