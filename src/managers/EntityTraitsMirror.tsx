import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { useOpeningPickContext } from '@/contexts/OpeningPickContext';
import { Hint } from '@/components/ui/typography';
import { usePinWorld } from '@/contexts/usePinWorld';
import { type EntityRoot, type TraitStore } from '@/contexts/TraitStoreContext';
import { editorGateInput } from '@/lib/owners';
import { startingGateStats } from '@/lib/gateStats';
import { ownedTraitWrites } from '@/lib/ownedTraits';
import type { Entity } from '@/types';
import EntityTraitsEditor, { type EntityTraitStore } from './EntityTraitsEditor';

/**
 * A trait store over one world entity: its own traits fill the tree's root, every write lands on it through
 * the world's entity edit, and its links read their originals from the world live. It stays on world: gates
 * read every owner, the Condition picker offers personas, and the pin rows read the world's rivals.
 */
function useWorldEntityTraitStore(entity: Entity): EntityTraitStore {
  const traits = useAuthoredWorld('traits');
  const traitGroups = useAuthoredWorld('traitGroups');
  const entities = useAuthoredWorld('entities');
  const items = useAuthoredWorld('items');
  const stats = useAuthoredWorld('stats');
  const statGroups = useAuthoredWorld('statGroups');
  const worldOptions = useAuthoredWorld('options');
  const worldOverview = useAuthoredWorld('worldOverview');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const placementLetters = useDerivedWorld('placementLetters');
  const { editEntity, retargetConditions } = useWorldActions();
  const pinWorld = usePinWorld();
  const weather = worldOverview?.weather;
  const defaultTime = worldOverview?.defaultTime;
  const openingPick = useOpeningPickContext();
  const opening = openingPick?.pick;
  const openings = openingPick?.groups;
  const gateInput = useMemo(
    () => editorGateInput(
      { traits, traitGroups, entities, items, options: worldOptions, weather, defaultTime, opening, openings }, startingGateStats({ stats, statGroups, entities }),
    ),
    [traits, traitGroups, entities, items, worldOptions, weather, defaultTime, opening, openings, stats, statGroups],
  );
  return useMemo(() => {
    const edit = (change: (e: Entity) => Entity) => editEntity(entity.id, change);
    const entityRoot: EntityRoot = { owner: entity, world: { traits, traitGroups, placeholders } };
    const store: TraitStore = {
      traits: entity.traits ?? [],
      traitGroups: entity.traitGroups ?? [],
      entities: [],
      placeholders,
      stats,
      statGroups,
      placementLetters,
      placeholderOwners,
      ...ownedTraitWrites(edit),
      editEntity,
      retargetConditions,
      gateInput,
      pinWorld,
    };
    return { ...store, entityRoot };
  }, [entity, traits, traitGroups, placeholders, stats, statGroups, placementLetters, placeholderOwners, editEntity, retargetConditions, gateInput, pinWorld]);
}

/**
 * The entity panel's Traits tab: the Traits tab's tree, toolbar and panels over one world entity, stacked so
 * a selected trait's details slide in over the list. The World Editor holds the selection, as it holds the
 * panel's tab, since the panel remounts per entity; the editor clears one the entity doesn't hold.
 */
const EntityTraitsMirror = ({ entity, selectedId, onSelect, onOpenEffects, onOpenSkills }: {
  entity: Entity;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab, for the Add menu's line with no Skills. */
  onOpenSkills?: () => void;
}) => {
  const { t } = useTranslation('editor');
  const store = useWorldEntityTraitStore(entity);
  return (
    <EntityTraitsEditor
      store={store}
      layout="stacked"
      selectedId={selectedId}
      onSelect={onSelect}
      onOpenEffects={onOpenEffects}
      onOpenSkills={onOpenSkills}
      ownerLine={false}
      placeholder={t(($) => $.editor.entityTraitsMirror.filterTraits)}
      emptyHint={<Hint className="p-2">{t(($) => $.editor.entityTraitsMirror.emptyHint)}</Hint>}
    />
  );
};

export default EntityTraitsMirror;
