import { FACET_LABEL } from '@/lib/inventory/effects';
import { traitStatRows } from '@/lib/traitRows';
import { TRAIT_PANEL_TABS, type TraitPanelTab } from '@/views/traitPanelTabs';
import type { Stat, Trait } from '@/types';
import type { PageContext, WorldPage } from './pageContext';
import { facts, field, lines, signed } from './pageText';
import { scriptsText } from './scriptFields';
import { openOwned, type FocusPlaces, type WorldKind } from './worldKind';

/** A trait's page. A stat it names resolves among the owner's own stats first. */
export const traitPage = (page: PageContext, trait: Trait, owner?: string, own?: readonly Stat[]): WorldPage =>
  page.page('trait', {
    id: trait.id, name: trait.name, trail: owner ? [owner] : [],
    body: lines(
      facts(owner && `Trait of ${owner}`, trait.isDefault && 'On by default', trait.playerToggle && 'Player can switch it', trait.mode === 'alwaysOn' && 'Always on', trait.mode === 'hidden' && 'Hidden'),
      field('Player Description', trait.playerDescription),
      field('AI Description', trait.aiDescription),
      traitStatRows(trait).length > 0 && `**Modifiers:**\n${traitStatRows(trait).map((row) => `- ${FACET_LABEL[row.facet](page.statName(row.statId, own))}: ${signed(row)}`).join('\n')}`,
      scriptsText(trait.scripts, page),
    ),
  });

export const traitKind: WorldKind<FocusPlaces> = {
  name: 'Trait',
  tabs: TRAIT_PANEL_TABS,
  focus: { noun: 'trait', ledgers: ['worldEditorTrait'], tabs: { 'worldEditor.scripts': 'scripts' satisfies TraitPanelTab } },
  pages: (page) => page.world.traits.map((trait) => traitPage(page, trait)),
  open: openOwned('trait'),
};
