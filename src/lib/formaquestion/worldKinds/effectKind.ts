import { EFFECT_PANEL_TABS, type EffectPanelTab } from '@/views/effectPanelTabs';
import { EFFECT_FIELDS } from './effectFields';
import { tabbedFacts } from './fieldTable';
import type { FocusPlaces, WorldKind } from './worldKind';

export const effectKind: WorldKind<FocusPlaces> = {
  name: 'Effect',
  tabs: EFFECT_PANEL_TABS,
  focus: { noun: 'effect', ledgers: ['worldEditorEffect'], tabs: { 'worldEditor.scripts': 'scripts' satisfies EffectPanelTab } },
  pages: (page) => (page.world.effects ?? []).map((effect) =>
    page.page('effect', { id: effect.id, name: effect.name, kindLine: 'Effect', body: tabbedFacts(EFFECT_FIELDS, effect, page) })),
  open: (id, editor) => editor.select('effects', id),
};
