import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { DICTIONARY_BOOK_PANEL_TABS, dictionaryBookPanelTabLabel } from './dictionaryBookPanelTabs';
import { DICTIONARY_EDITOR_TABS, dictionaryEditorTabLabel } from './dictionaryEditorTabs';
import { DICTIONARY_PANEL_TABS, dictionaryPanelTabLabel } from './dictionaryPanelTabs';
import { EFFECT_PANEL_TABS, effectPanelTabLabel } from './effectPanelTabs';
import { ENTITY_EDITOR_TABS, ENTITY_PANEL_TABS, entityEditorTabLabel, entityPanelTabLabel, entityPanelTabsFor } from './entityPanelTabs';
import { ITEM_PANEL_TABS, itemPanelTabLabel } from './itemPanelTabs';
import { LOCATION_PANEL_TABS, locationPanelTabLabel } from './locationPanelTabs';
import { OVERVIEW_PANEL_TABS, overviewPanelTabLabel } from './overviewPanelTabs';
import { PLACEHOLDER_PANEL_TABS, placeholderPanelTabLabel } from './placeholderPanelTabs';
import { STAT_PANEL_TABS, statPanelTabLabel } from './statPanelTabs';
import { TRAIT_PANEL_TABS, traitPanelTabLabel } from './traitPanelTabs';
import { WORLD_EDITOR_TAB_GROUPS, WORLD_EDITOR_TABS, editorTabGroupsFor, worldEditorTabGroupLabel, worldEditorTabLabel } from './worldEditorTabs';

type Row = [value: string, fixed: string, shown: string];

/** Each tab with the name the player reads beside its fixed label. */
const pairs = <V extends string>(tabs: readonly { value: V; label: string }[], label: (value: V) => string): Row[] =>
  tabs.map((tab) => [tab.value, tab.label, label(tab.value)]);

// The fixed English label feeds the surface labels and the help prompt; the catalog name is what the player reads.
describe.each<[string, Row[]]>([
  ['World Editor', pairs(WORLD_EDITOR_TABS, worldEditorTabLabel)],
  ['World Editor group', WORLD_EDITOR_TAB_GROUPS.map((group): Row => [group.id, group.label, worldEditorTabGroupLabel(group.id)])],
  ['overview', pairs(OVERVIEW_PANEL_TABS, overviewPanelTabLabel)],
  ['entity', pairs(ENTITY_PANEL_TABS, entityPanelTabLabel)],
  ['library entity editor', pairs(ENTITY_EDITOR_TABS, entityEditorTabLabel)],
  ['item', pairs(ITEM_PANEL_TABS, itemPanelTabLabel)],
  ['effect', pairs(EFFECT_PANEL_TABS, effectPanelTabLabel)],
  ['location', pairs(LOCATION_PANEL_TABS, locationPanelTabLabel)],
  ['stat', pairs(STAT_PANEL_TABS, statPanelTabLabel)],
  ['trait', pairs(TRAIT_PANEL_TABS, traitPanelTabLabel)],
  ['dictionary entry', pairs(DICTIONARY_PANEL_TABS, dictionaryPanelTabLabel)],
  ['dictionary book', pairs(DICTIONARY_BOOK_PANEL_TABS, dictionaryBookPanelTabLabel)],
  ['library dictionary editor', pairs(DICTIONARY_EDITOR_TABS, dictionaryEditorTabLabel)],
  ['placeholder', pairs(PLACEHOLDER_PANEL_TABS, placeholderPanelTabLabel)],
])('%s tab names', (_table, rows) => {
  it.each(rows)('%s reads its fixed label in English', (_value, fixed, shown) => {
    expect(shown).toBe(fixed);
  });
});

describe('the tabs an editor renders', () => {
  it('read the catalog, not the fixed label', async () => {
    await act(() => i18n.changeLanguage(TEST_LANGUAGE));
    const profile = entityPanelTabsFor(true).find((tab) => tab.value === 'profile');
    const content = editorTabGroupsFor(true).find((group) => group.id === 'content');
    expect(profile?.label).toBe(entityPanelTabLabel('profile'));
    expect(profile?.label).not.toBe('Profile');
    expect(content?.label).not.toBe('Content');
    expect(content?.tabs[0].label).not.toBe('Entities');
  });
});
