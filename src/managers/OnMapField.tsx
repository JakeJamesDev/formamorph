import { Trans, useTranslation } from 'react-i18next';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { Hint } from '@/components/ui/typography';
import { OptionSwitcher } from '@/components/SettingsRows';
import { i18n } from '@/i18n/instance';
import { fieldFrame } from '@/lib/historyField';
import { ON_MAP_INFO, ON_MAP_OPTIONS, onMapOf, withOnMap } from '@/lib/onMap';
import type { Entity } from '@/types';

/** How the player's map shows an entity. `commit` writes the whole entity under a history label. */
export function OnMapField({ entity, commit }: { entity: Entity; commit: (label: string, next: Entity) => void }) {
  const { t } = useTranslation('editor');
  const value = onMapOf(entity);
  return (
    <div className="space-y-1.5" {...fieldFrame('onMap')}>
      <InfoLabel field={t(($) => $.editor.onMapField.onMap)} info={ON_MAP_INFO} />
      <Hint><Trans t={t} i18nKey={($) => $.editor.onMapField.onceMetNeedsStrangerName} components={{ b: <b /> }} /></Hint>
      <OptionSwitcher
        ariaLabel={t(($) => $.editor.onMapField.onMap)} value={value} options={ON_MAP_OPTIONS}
        onChange={(next) => commit(i18n.t(($) => $.editor.onMapField.historyChangeOnMap), withOnMap(entity, next))}
      />
    </div>
  );
}
