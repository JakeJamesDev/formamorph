import { TRAIT_PANEL_TABS, type TraitPanelTab } from '@/views/traitPanelTabs';
import type { Trait } from '@/types';
import { tabbedFacts } from './fieldTable';
import type { PageContext, WorldPage } from './pageContext';
import { TRAIT_FIELDS } from './traitFields';
import { openOwned, type FocusPlaces, type WorldKind } from './worldKind';

/** A trait's page. `owner` is the entity that holds it; absent for the world's. */
export const traitPage = (page: PageContext, trait: Trait, owner?: string): WorldPage =>
  page.page('trait', { id: trait.id, name: trait.name, trail: owner ? [owner] : [], kindLine: owner ? `Trait of ${owner}` : 'Trait', body: tabbedFacts(TRAIT_FIELDS, trait, page) });

export const traitKind: WorldKind<FocusPlaces> = {
  name: 'Trait',
  tabs: TRAIT_PANEL_TABS,
  focus: { noun: 'trait', ledgers: ['worldEditorTrait'], tabs: { 'worldEditor.scripts': 'scripts' satisfies TraitPanelTab } },
  pages: (page) => page.world.traits.map((trait) => traitPage(page, trait)),
  open: openOwned('trait'),
};
