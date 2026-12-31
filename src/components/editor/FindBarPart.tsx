import { memo, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useAuthoredWorld, useAuthoredWorldStore, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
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
function useSearchCollector(searching: MutableRefObject<boolean>) {
  const world = useAuthoredWorldStore();
  const placeholders = useDerivedWorld('allPlaceholders');
  const { advanced } = useEditorMode();
  const writeScripts = useScriptWrites();
  const {
    updateWorldOverview, updateStat, updateStatGroup, updateEntity, updateEntityGroup, updateLocation, updateConnection, updateTrait,
    updateTraitGroup, updateDictionary, updateDictionaryEntry, updatePlaceholder, updatePlaceholderGroup, updateItem, updateItemGroup,
    updateEffect, updateEffectGroup, updateSkill, updateSkillGroup, updateWorldTool,
    updateCurrency, updateBody, updateSlot, updateOption,
  } = useWorldActions();
  // Counts the edits made while a search runs; a new identity makes the bar collect again.
  const [edits, setEdits] = useState(0);
  useEffect(() => world.subscribe(() => { if (searching.current) setEdits((n) => n + 1); }), [world, searching]);
  // A hit on a tab this mode hides has nowhere to navigate to, so it isn't a hit.
  const reachable = useMemo(() => new Set<string>(editorTabsFor(advanced).map((t) => t.value)), [advanced]);
  return useCallback(() => {
    void edits;
    const {
      worldOverview, stats, statGroups, entities, entityGroups, locations, connections, traits, traitGroups, dictionaries,
      placeholderGroups, items, itemGroups, scripts, tools, effects, effectGroups, skills, skillGroups, currencies, bodies, slots, options,
    } = world.getSnapshot();
    return collectSearchTargets({
      worldOverview, stats, statGroups, entities, entityGroups, locations, connections, traits, traitGroups, dictionaries, placeholders,
      placeholderGroups, items, itemGroups, scripts, tools, updateWorldOverview, updateStat, updateStatGroup, updateEntity,
      updateEntityGroup, updateLocation, updateConnection, updateTrait, updateTraitGroup, updateDictionary, updateDictionaryEntry,
      updatePlaceholder, updatePlaceholderGroup, updateItem, updateItemGroup, effects, updateEffect, effectGroups, updateEffectGroup,
      skills, updateSkill, skillGroups, updateSkillGroup, advanced, writeScripts, updateTool: updateWorldTool,
      currencies, updateCurrency, bodies, updateBody, slots, updateSlot, worldOptions: options, updateWorldOption: updateOption,
    }).filter((t) => reachable.has(t.tab));
  }, [edits, world, reachable, advanced, placeholders, writeScripts, updateWorldOverview, updateStat, updateStatGroup, updateEntity,
    updateEntityGroup, updateLocation, updateConnection, updateTrait, updateTraitGroup, updateDictionary, updateDictionaryEntry,
    updatePlaceholder, updatePlaceholderGroup, updateItem, updateItemGroup, updateEffect, updateEffectGroup, updateSkill,
    updateSkillGroup, updateWorldTool, updateCurrency, updateBody, updateSlot, updateOption]);
}

export function FindBarPartBody({ layout, onNavigate, onClose, onLeave }: FindBarPartProps) {
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const placeholderGroups = useAuthoredWorld('placeholderGroups');
  const { addPlaceholder } = useWorldActions();
  const { advanced } = useEditorMode();
  // A ref, so starting a search redraws nothing here.
  const searching = useRef(layout === 'floating');
  const onSearchingChange = useCallback((on: boolean) => { searching.current = on; }, []);
  const collect = useSearchCollector(searching);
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
    onSearchingChange,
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
