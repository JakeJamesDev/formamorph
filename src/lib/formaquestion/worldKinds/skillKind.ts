import { SKILL_PANEL_TABS, type SkillPanelTab } from '@/views/skillPanelTabs';
import { SKILL_FIELDS } from './skillFields';
import { tabbedFacts } from './fieldTable';
import type { FocusPlaces, WorldKind } from './worldKind';

export const skillKind: WorldKind<FocusPlaces> = {
  name: 'Skill',
  tabs: SKILL_PANEL_TABS,
  focus: { noun: 'skill', ledgers: ['worldEditorSkill'], tabs: { 'worldEditor.scripts': 'scripts' satisfies SkillPanelTab } },
  pages: (page) => (page.world.skills ?? []).map((skill) =>
    page.page('skill', { id: skill.id, name: skill.name, kindLine: 'Skill', body: tabbedFacts(SKILL_FIELDS, skill, page) })),
  open: (id, editor) => editor.select('skills', id),
};
