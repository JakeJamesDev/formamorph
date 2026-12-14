import { STAT_PANEL_TABS, type StatPanelTab } from '@/views/statPanelTabs';
import type { Stat } from '@/types';
import { tabbedFacts } from './fieldTable';
import type { PageContext, WorldPage } from './pageContext';
import { STAT_FIELDS } from './statFields';
import { openOwned, type FocusPlaces, type WorldKind } from './worldKind';

/** A stat's page. `owner` is the entity that holds it; absent for the player's. */
export const statPage = (page: PageContext, stat: Stat, owner?: string): WorldPage =>
  page.page('stat', { id: stat.id, name: stat.name, trail: owner ? [owner] : [], kindLine: owner ? `Stat of ${owner}` : 'Stat', body: tabbedFacts(STAT_FIELDS, stat, page) });

export const statKind: WorldKind<FocusPlaces> = {
  name: 'Stat',
  tabs: STAT_PANEL_TABS,
  focus: { noun: 'stat', ledgers: ['worldEditorStat'], tabs: { 'worldEditor.scripts': 'code' satisfies StatPanelTab } },
  pages: (page) => page.world.stats.map((stat) => statPage(page, stat)),
  open: openOwned('stat'),
};
