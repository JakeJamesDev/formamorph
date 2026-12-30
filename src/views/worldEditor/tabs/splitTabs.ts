import { MediaActions, MediaDetail, MediaList, MediaToolbar } from './media/MediaTab';
import { holdsMedia } from './media/rules';
import { ScriptDetail, ScriptFooter, ScriptList, ScriptToolbar } from './scripts/ScriptsTab';
import { holdsScript } from '@/managers/useWorldScriptsAdapter';
import { EffectDetail, EffectList, EffectToolbar } from './effects/EffectsTab';
import { holdsEffect } from './effects/rules';
import { EntityActions, EntityDetail, EntityList, EntityToolbar } from './entities/EntitiesTab';
import { holdsEntity } from './entities/rules';
import { SkillDetail, SkillList, SkillToolbar } from './skills/SkillsTab';
import { holdsSkill } from './skills/rules';
import { DictionaryActions, DictionaryDetail, DictionaryList, DictionaryToolbar } from './dictionary/DictionaryTab';
import { OpeningDetail, OpeningList, OpeningToolbar } from './openings/OpeningsTab';
import { OptionDetail, OptionList, OptionToolbar } from './options/OptionsTab';
import { holdsOption } from './options/rules';
import { PlaceholderDetail, PlaceholderFooter, PlaceholderList, PlaceholderToolbar } from './placeholders/PlaceholdersTab';
import { holdsPlaceholder, placeholderPanel } from './placeholders/rules';
import { ToolDetail, ToolFooter, ToolList, ToolToolbar } from './tools/ToolsTab';
import { lookupDictionaryItem } from '@/managers/useWorldDictionaryAdapter';
import { holdsTool } from '@/managers/useWorldToolsAdapter';
import { ItemDetail, ItemList, ItemToolbar } from './items/ItemsTab';
import { holdsItem } from './items/rules';
import { LocationDetail, LocationList, LocationToolbar } from './locations/LocationsTab';
import { holdsLocation } from './locations/rules';
import { StatDetail, StatFooter, StatList, StatToolbar } from './stats/StatsTab';
import { holdsStat } from './stats/rules';
import { TraitDetail, TraitFooter, TraitList, TraitToolbar } from './traits/TraitsTab';
import { holdsTrait } from './traits/rules';
import { shownLocation } from '@/managers/useWorldLocationsAdapter';
import { statFills } from '@/managers/useWorldStatsAdapter';
import { traitFills } from '@/managers/useWorldTraitsAdapter';
import type { RevealTab } from '@/lib/historyReveal';
import type { SplitTab } from './types';

// Each tabbed panel fills the pane; a group's panel scrolls.
const SPLIT_TABS: Record<Exclude<RevealTab, 'overview'>, SplitTab> = {
  media: {
    Toolbar: MediaToolbar,
    List: MediaList,
    Detail: MediaDetail,
    Actions: MediaActions,
    layout: (id, data, { get }) => ({ held: holdsMedia(id, data.world, { get }), fills: false }),
  },
  scripts: {
    Toolbar: ScriptToolbar,
    List: ScriptList,
    Detail: ScriptDetail,
    Footer: ScriptFooter,
    layout: (id, data) => ({ held: holdsScript(id, data.world), fills: false }),
  },
  stats: {
    Toolbar: StatToolbar,
    List: StatList,
    Detail: StatDetail,
    Footer: StatFooter,
    layout: (id, data, { search, advanced }) => ({ held: holdsStat(id, data.world, advanced), fills: statFills(id, { ...data, ...data.world, placeholders: data.placeholders }, search, advanced) }),
  },
  traits: {
    Toolbar: TraitToolbar,
    List: TraitList,
    Detail: TraitDetail,
    Footer: TraitFooter,
    layout: (id, data, { advanced }) => ({ held: holdsTrait(id, data.world, advanced), fills: traitFills(id, { ...data.world, traitGroups: data.world.traitGroups ?? [] }, advanced) }),
  },
  items: {
    Toolbar: ItemToolbar,
    List: ItemList,
    Detail: ItemDetail,
    layout: (id, data) => ({ held: holdsItem(id, data.world), fills: !!data.world.items?.some((item) => item.id === id) }),
  },
  locations: {
    Toolbar: LocationToolbar,
    List: LocationList,
    Detail: LocationDetail,
    layout: (id, data, { search }) => ({
      held: holdsLocation(id, data.world),
      fills: !!shownLocation(id, data.world.locations, search.term, {
        placeholders: data.placeholders, letters: data.placementLetters, owners: data.placeholderOwners,
      }),
    }),
    ownsSlot: (locationView) => locationView === 'canvas',
  },
  entities: {
    Toolbar: EntityToolbar,
    List: EntityList,
    Detail: EntityDetail,
    Actions: EntityActions,
    layout: (id, data) => ({ held: holdsEntity(id, data.world), fills: data.world.entities.some((e) => e.id === id) }),
  },
  effects: {
    Toolbar: EffectToolbar,
    List: EffectList,
    Detail: EffectDetail,
    layout: (id, data) => ({ held: holdsEffect(id, data.world), fills: !!data.world.effects?.some((item) => item.id === id) }),
  },
  skills: {
    Toolbar: SkillToolbar,
    List: SkillList,
    Detail: SkillDetail,
    layout: (id, data) => ({ held: holdsSkill(id, data.world), fills: !!data.world.skills?.some((item) => item.id === id) }),
  },
  dictionary: {
    Toolbar: DictionaryToolbar,
    List: DictionaryList,
    Detail: DictionaryDetail,
    Actions: DictionaryActions,
    layout: (id, data) => {
      const { book, entry, entryBook } = lookupDictionaryItem(data.world.dictionaries, id);
      const held = !!(book ?? entry);
      return { held, fills: held, scopeId: (book ?? entryBook)?.id };
    },
  },
  placeholders: {
    Toolbar: PlaceholderToolbar,
    List: PlaceholderList,
    Detail: PlaceholderDetail,
    Footer: PlaceholderFooter,
    layout: (id, data) => {
      return { held: holdsPlaceholder(id, data.world), ...placeholderPanel(id, data.world) };
    },
  },
  tools: {
    Toolbar: ToolToolbar,
    List: ToolList,
    Detail: ToolDetail,
    Footer: ToolFooter,
    layout: (id, data, view) => ({
      held: holdsTool(id, data.world.tools ?? [], view.get('toolDraft')),
      // Only the draft's editor fills the pane.
      fills: view.get('toolDraft')?.tool.id === id,
    }),
  },
  options: {
    Toolbar: OptionToolbar,
    List: OptionList,
    Detail: OptionDetail,
    layout: (id, data) => ({ held: holdsOption(id, data.world), fills: false }),
  },
  openings: {
    Toolbar: OpeningToolbar,
    List: OpeningList,
    Detail: OpeningDetail,
    // A missing owner draws This World, so a pushed detail stays open until the rule selects it.
    layout: () => ({ held: true, fills: false }),
  },
};

/** The open tab's parts, or undefined for Overview, which has no list. */
export const splitTab = (tab: string): SplitTab | undefined => (SPLIT_TABS as Partial<Record<string, SplitTab>>)[tab];
