import { memo, useCallback, useMemo } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { useEditorMode } from '@/lib/editorMode';
import { targetAttribute } from '@/lib/surface/surfaceTargets';
import { collectSearchTargets, type SearchMatch } from '@/lib/worldSearch';
import { useScriptWrites } from '@/managers/useWorldScriptsAdapter';
import { editorTabsFor } from '@/views/worldEditorTabs';
import { useFindBarView } from './EditorFindBar';

const DOCKED_FIELD = targetAttribute('worldEditor', 'find-button');

interface FindBarPartProps {
  layout: 'floating' | 'docked';
  onNavigate: (match: SearchMatch | null) => void;
  onClose: () => void;
  /** Docked: focus left the search. */
  onLeave?: () => void;
}

/** Collects the fields a search reads, over the world as it is when the search runs. */
function useSearchCollector() {
  const world = useGameData();
  const { advanced } = useEditorMode();
  const writeScripts = useScriptWrites();
  const {
    worldOverview, stats, statGroups, entities, entityGroups, locations, connections, traits, traitGroups, dictionaries, placeholders,
    placeholderGroups, items, itemGroups, worldScripts, worldTools, effects, effectGroups, skills, skillGroups,
    updateWorldOverview, updateStat, updateStatGroup, updateEntity, updateEntityGroup, updateLocation, updateConnection, updateTrait,
    updateTraitGroup, updateDictionary, updateDictionaryEntry, updatePlaceholder, updatePlaceholderGroup, updateItem, updateItemGroup,
    updateEffect, updateEffectGroup, updateSkill, updateSkillGroup, updateWorldTool,
  } = world;
  // A hit on a tab this mode hides has nowhere to navigate to, so it isn't a hit.
  const reachable = useMemo(() => new Set<string>(editorTabsFor(advanced).map((t) => t.value)), [advanced]);
  return useCallback(() => collectSearchTargets({
    worldOverview, stats, statGroups, entities, entityGroups, locations, connections, traits, traitGroups, dictionaries, placeholders,
    placeholderGroups, items, itemGroups, scripts: worldScripts, tools: worldTools, updateWorldOverview, updateStat, updateStatGroup, updateEntity,
    updateEntityGroup, updateLocation, updateConnection, updateTrait, updateTraitGroup, updateDictionary, updateDictionaryEntry,
    updatePlaceholder, updatePlaceholderGroup, updateItem, updateItemGroup, effects, updateEffect, effectGroups, updateEffectGroup, skills, updateSkill, skillGroups, updateSkillGroup, advanced, writeScripts, updateTool: updateWorldTool,
  }).filter((t) => reachable.has(t.tab)), [reachable, advanced, worldOverview, stats, updateStatGroup, statGroups, entities, entityGroups, locations,
    connections, traits, traitGroups, dictionaries, placeholders, placeholderGroups, items, itemGroups, worldScripts, worldTools, updateWorldOverview,
    updateStat, updateEntity, updateEntityGroup, updateLocation, updateConnection, updateTrait, updateTraitGroup, updateDictionary,
    updateDictionaryEntry, updatePlaceholder, updatePlaceholderGroup, updateItem, updateItemGroup, effects, updateEffect, effectGroups,
    updateEffectGroup, skills, updateSkill, skillGroups, updateSkillGroup, writeScripts, updateWorldTool]);
}

export function FindBarPartBody({ layout, onNavigate, onClose, onLeave }: FindBarPartProps) {
  const { placeholders, placementLetters, placeholderOwners, placeholderGroups, addPlaceholder } = useGameData();
  const { advanced } = useEditorMode();
  const collect = useSearchCollector();
  const focusSignal = useEditorView('dockedFocusSignal');
  const expanded = useEditorView('dockedExpanded');
  const setExpanded = useEditorViewSetter('dockedExpanded');
  const startWithReplace = useEditorView('findWithReplace');
  const docked = layout === 'docked';
  // The view runs in this component, so the bar's query and matches are this part's own state.
  return useFindBarView({
    layout,
    ...(docked
      ? { focusSignal, expanded, onExpandedChange: setExpanded, fieldAttributes: DOCKED_FIELD, onLeave }
      : { startWithReplace }),
    targets: collect,
    placeholders,
    placementLetters,
    placeholderOwners,
    placeholderGroups,
    // Follows the Placeholders tab, which Simple mode hides.
    allowPlaceholderReplace: advanced,
    onNavigate,
    onAddPlaceholder: addPlaceholder,
    onClose,
  });
}

export const FindBarPart = memo(FindBarPartBody);
