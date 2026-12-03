import { InfoLabel } from '@/components/editor/InfoLabel';
import { Hint } from '@/components/ui/typography';
import { OptionSwitcher } from '@/components/SettingsRows';
import { fieldFrame } from '@/lib/historyField';
import { ON_MAP_INFO, ON_MAP_OPTIONS, onMapOf, withOnMap } from '@/lib/onMap';
import type { Entity } from '@/types';

/** How the player's map shows an entity. `commit` writes the whole entity under a history label. */
export function OnMapField({ entity, commit }: { entity: Entity; commit: (label: string, next: Entity) => void }) {
  const value = onMapOf(entity);
  return (
    <div className="space-y-1.5" {...fieldFrame('onMap')}>
      <InfoLabel field="On Map" info={ON_MAP_INFO} />
      <Hint><b>Once Met</b> needs a <b>Stranger Name</b></Hint>
      <OptionSwitcher
        ariaLabel="On Map" value={value} options={ON_MAP_OPTIONS}
        onChange={(next) => commit('Change On Map', withOnMap(entity, next))}
      />
    </div>
  );
}
