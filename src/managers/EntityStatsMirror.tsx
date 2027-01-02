import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Hint } from '@/components/ui/typography';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import type { Entity } from '@/types';
import EntityStatsEditor from './EntityStatsEditor';
import { useOwnedStatDelete } from './useOwnedStatDelete';

/**
 * The entity panel's Stats tab: the shared entity stats editor over one world entity, stacked so a selected
 * stat's details slide in over the list. Its links read the world's Blueprints live, and every write lands on
 * the entity through the world's entity edit. The World Editor holds the selection, as it holds the panel's
 * tab, since the panel remounts per entity.
 */
const EntityStatsMirror = ({ entity, selectedId, onSelect }: {
  entity: Entity;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) => {
  const { t } = useTranslation('editor');
  const stats = useAuthoredWorld('stats');
  const statGroups = useAuthoredWorld('statGroups');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const placementLetters = useDerivedWorld('placementLetters');
  const { editEntity } = useWorldActions();
  const world = useMemo(() => ({ stats, statGroups }), [stats, statGroups]);
  const { ask, dialog } = useOwnedStatDelete();
  return (
    <>
      <EntityStatsEditor
        entity={entity}
        world={world}
        edit={(change) => editEntity(entity.id, change)}
        confirmRemove={(change, name) => ask(entity.id, change, name)}
        names={{ placeholders, letters: placementLetters, owners: placeholderOwners }}
        layout="stacked"
        selectedId={selectedId}
        onSelect={onSelect}
        canLink
        placeholder={t(($) => $.editor.entityStatsMirror.filterStats)}
        emptyHint={<Hint className="p-2">{t(($) => $.editor.entityStatsMirror.emptyHint)}</Hint>}
      />
      {dialog}
    </>
  );
};

export default EntityStatsMirror;
