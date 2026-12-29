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
import type { RevealTab } from '@/lib/historyReveal';
import type { SplitTab } from './types';

// Each tabbed panel fills the pane; a group's panel scrolls.
const SPLIT_TABS: Partial<Record<RevealTab, SplitTab>> = {
  entities: {
    Toolbar: EntityToolbar,
    List: EntityList,
    Detail: EntityDetail,
    Actions: EntityActions,
    layout: (id, data) => ({ held: holdsEntity(id, data), fills: data.entities.some((e) => e.id === id) }),
  },
  effects: {
    Toolbar: EffectToolbar,
    List: EffectList,
    Detail: EffectDetail,
    layout: (id, data) => ({ held: holdsEffect(id, data), fills: !!data.effects?.some((item) => item.id === id) }),
  },
  skills: {
    Toolbar: SkillToolbar,
    List: SkillList,
    Detail: SkillDetail,
    layout: (id, data) => ({ held: holdsSkill(id, data), fills: !!data.skills?.some((item) => item.id === id) }),
  },
  dictionary: {
    Toolbar: DictionaryToolbar,
    List: DictionaryList,
    Detail: DictionaryDetail,
    Actions: DictionaryActions,
    layout: (id, data) => {
      const { book, entry, entryBook } = lookupDictionaryItem(data.dictionaries, id);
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
      const world = data.getWorldData();
      return { held: holdsPlaceholder(id, world), ...placeholderPanel(id, world) };
    },
  },
  tools: {
    Toolbar: ToolToolbar,
    List: ToolList,
    Detail: ToolDetail,
    Footer: ToolFooter,
    layout: (id, data, view) => ({
      held: holdsTool(id, data.getWorldData().tools ?? [], view.get('toolDraft')),
      // Only the draft's editor fills the pane.
      fills: view.get('toolDraft')?.tool.id === id,
    }),
  },
  options: {
    Toolbar: OptionToolbar,
    List: OptionList,
    Detail: OptionDetail,
    layout: (id, data) => ({ held: holdsOption(id, data), fills: false }),
  },
  openings: {
    Toolbar: OpeningToolbar,
    List: OpeningList,
    Detail: OpeningDetail,
    // A missing owner draws This World, so a pushed detail stays open until the rule selects it.
    layout: () => ({ held: true, fills: false }),
  },
};

/** The open tab's parts, or undefined for a tab the interim host still runs. */
export const splitTab = (tab: string): SplitTab | undefined => SPLIT_TABS[tab as RevealTab];
