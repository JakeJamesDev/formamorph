import { EffectDetail, EffectList, EffectToolbar } from './effects/EffectsTab';
import { holdsEffect } from './effects/rules';
import { EntityActions, EntityDetail, EntityList, EntityToolbar } from './entities/EntitiesTab';
import { holdsEntity } from './entities/rules';
import { SkillDetail, SkillList, SkillToolbar } from './skills/SkillsTab';
import { holdsSkill } from './skills/rules';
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
};

/** The open tab's parts, or undefined for a tab the interim host still runs. */
export const splitTab = (tab: string): SplitTab | undefined => SPLIT_TABS[tab as RevealTab];
