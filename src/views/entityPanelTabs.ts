/** The entity tabs, in order, for both entity editors. `EntityManager`'s `PanelTabsList` and the library
 *  `EntityEditorModal` render from these, and the dev-router ledgers (`DEV_MODAL_TABS.worldEditorEntity`,
 *  `DEV_MODAL_TABS.entityEditor`, `DEV_MODAL_TABS.entityEditorEntity`) are guarded against them in
 *  `devRouter.test.ts`. */
import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { AlignLeft } from 'lucide-react';

import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { isOpeningFieldKey } from '@/lib/openings';
import { tabForField } from './findFocus';
import { withTabLabels } from './tabLabels';

export const ENTITY_PANEL_TABS = [
  { value: 'profile', label: fixedEnglish('Profile'), icon: ELEMENT_ICONS.entity },
  { value: 'descriptions', label: fixedEnglish('Descriptions'), icon: AlignLeft },
  { value: 'items', label: fixedEnglish('Items'), icon: ELEMENT_ICONS.item, worldOnly: true },
  { value: 'skills', label: fixedEnglish('Skills'), icon: ELEMENT_ICONS.skill, worldOnly: true },
  { value: 'presence', label: fixedEnglish('Presence'), icon: ELEMENT_ICONS.location, worldOnly: true },
  { value: 'traits', label: fixedEnglish('Traits'), icon: ELEMENT_ICONS.trait, advancedOnly: true },
  { value: 'stats', label: fixedEnglish('Stats'), icon: ELEMENT_ICONS.stat, advancedOnly: true },
  { value: 'placeholders', label: fixedEnglish('Placeholders'), icon: ELEMENT_ICONS.placeholder, advancedOnly: true },
  { value: 'openings', label: fixedEnglish('Openings'), icon: ELEMENT_ICONS.opening, advancedOnly: true },
] as const;

export type EntityPanelTab = (typeof ENTITY_PANEL_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function entityPanelTabLabel(tab: EntityPanelTab): string {
  switch (tab) {
    case 'profile': return i18n.t(($) => $.game.editorTabs.entity.profile);
    case 'descriptions': return i18n.t(($) => $.game.editorTabs.entity.descriptions);
    case 'items': return i18n.t(($) => $.game.editorTabs.entity.items);
    case 'skills': return i18n.t(($) => $.game.editorTabs.entity.skills);
    case 'presence': return i18n.t(($) => $.game.editorTabs.entity.presence);
    case 'traits': return i18n.t(($) => $.game.editorTabs.entity.traits);
    case 'stats': return i18n.t(($) => $.game.editorTabs.entity.stats);
    case 'placeholders': return i18n.t(($) => $.game.editorTabs.entity.placeholders);
    case 'openings': return i18n.t(($) => $.game.editorTabs.entity.openings);
  }
}

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones, as the editor's own strip does. */
export function entityPanelTabsFor(advanced: boolean) {
  return withTabLabels(ENTITY_PANEL_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly)), entityPanelTabLabel);
}

/** The panel tabs that the library entity editor puts on its top strip instead of the Entity sub-strip. */
type LibraryTopTab = 'traits' | 'stats' | 'placeholders';
const isLibraryTopTab = (value: EntityPanelTab): value is LibraryTopTab =>
  value === 'traits' || value === 'stats' || value === 'placeholders';

/** A tab only a world entity has: placements and Skills are world records. */
type WorldOnlyTab = Extract<(typeof ENTITY_PANEL_TABS)[number], { worldOnly: true }>['value'];

/** The library entity editor's sub-tabs, inside its Entity tab. It sits outside Simple and Advanced mode, so it
 *  shows each one, the Advanced-only included. */
export const ENTITY_EDITOR_SUBTABS = ENTITY_PANEL_TABS.filter(
  (t): t is Exclude<(typeof ENTITY_PANEL_TABS)[number], { value: LibraryTopTab | WorldOnlyTab }> =>
    !isLibraryTopTab(t.value) && !('worldOnly' in t),
);

export type EntityEditorSubTab = (typeof ENTITY_EDITOR_SUBTABS)[number]['value'];

/** The library entity editor's top tabs: Entity for the fields, then the panel's own Traits, Stats and Placeholders. */
export const ENTITY_EDITOR_TABS = [
  { value: 'entity', label: fixedEnglish('Entity'), icon: ELEMENT_ICONS.entity },
  ...ENTITY_PANEL_TABS.filter(
    (t): t is Extract<(typeof ENTITY_PANEL_TABS)[number], { value: LibraryTopTab }> => isLibraryTopTab(t.value),
  ),
] as const;

export type EntityEditorTab = (typeof ENTITY_EDITOR_TABS)[number]['value'];

/** The library entity editor's top tab name the player reads; `label` stays fixed English for the surface labels. */
export function entityEditorTabLabel(tab: EntityEditorTab): string {
  return tab === 'entity' ? i18n.t(($) => $.game.editorTabs.entityEditor.entity) : entityPanelTabLabel(tab);
}

/** Which tab holds each searchable field. An opening row's key names its id, so `entityTabForField` matches it
 *  apart. An alias arrives indexed, since the hit is on one chip, so it is
 *  listed in the bracket form `tabForField` matches those against. */
const tabByField: Record<string, EntityPanelTab> = {
  name: 'profile',
  type: 'profile',
  imageTags: 'profile',
  'aliases[]': 'profile',
  pronouns: 'profile',
  strangerName: 'profile',
  strangerDescription: 'descriptions',
  'relationships[].label': 'profile',
  playerDescription: 'descriptions',
  aiDescription: 'descriptions',
  aiSummary: 'descriptions',
};

/** The tab holding `fieldKey`, or `null` for a key no tab claims, such as a group's name. */
export function entityTabForField(fieldKey: string): EntityPanelTab | null {
  if (isOpeningFieldKey(fieldKey)) return 'openings';
  return tabForField(fieldKey, tabByField);
}

/** Where the library entity editor shows `fieldKey`: always the Entity tab, on the sub-tab that holds it. */
export function entityEditorTabForField(fieldKey: string): { tab: 'entity'; subTab: EntityEditorSubTab } | null {
  const owning = ENTITY_EDITOR_SUBTABS.find((t) => t.value === entityTabForField(fieldKey));
  return owning ? { tab: 'entity', subTab: owning.value } : null;
}
