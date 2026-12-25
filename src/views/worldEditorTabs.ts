import { Code, Images, SlidersHorizontal, Wrench, type LucideIcon } from 'lucide-react';

import { i18n } from '@/i18n/instance';
import { ELEMENT_ICONS } from '@/lib/elementIcons';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { withTabLabels } from './tabLabels';

/** The World Editor's tab groups, in Sections bar order. A group with no tab in the current mode draws nothing. */
export const WORLD_EDITOR_TAB_GROUPS = [
  { id: 'content', label: fixedEnglish('Content') },
  { id: 'combat', label: fixedEnglish('Combat') },
  { id: 'vocabulary', label: fixedEnglish('Vocabulary') },
  { id: 'logic', label: fixedEnglish('Logic') },
] as const;

export type WorldEditorTabGroupId = (typeof WORLD_EDITOR_TAB_GROUPS)[number]['id'];

/** The group name the player reads; `label` stays fixed English. */
export function worldEditorTabGroupLabel(group: WorldEditorTabGroupId): string {
  switch (group) {
    case 'content': return i18n.t(($) => $.game.editorTabs.worldEditorGroups.content);
    case 'combat': return i18n.t(($) => $.game.editorTabs.worldEditorGroups.combat);
    case 'vocabulary': return i18n.t(($) => $.game.editorTabs.worldEditorGroups.vocabulary);
    case 'logic': return i18n.t(($) => $.game.editorTabs.worldEditorGroups.logic);
  }
}

export interface WorldEditorTab {
  value: string;
  label: string;
  /** Left out for a tab that stands alone ahead of the groups. */
  group?: WorldEditorTabGroupId;
  icon: LucideIcon;
  advancedOnly?: boolean;
}

/** The World Editor's top-level tabs, in order. Single source of truth: the desktop strip and the mobile Sections bar
 *  render from this, and the dev-router ledger (`DEV_MODAL_TABS.worldEditor`) is guarded against it in
 *  `devRouter.test.ts`. */
/* eslint-disable no-restricted-syntax -- `group` holds Sections bar ids, not text */
export const WORLD_EDITOR_TABS = [
  { value: 'overview', label: fixedEnglish('Overview'), icon: ELEMENT_ICONS.world },
  { value: 'openings', label: fixedEnglish('Openings'), icon: ELEMENT_ICONS.opening, advancedOnly: true },
  { value: 'media', label: fixedEnglish('Media'), icon: Images },
  { value: 'entities', label: fixedEnglish('Entities'), group: 'content', icon: ELEMENT_ICONS.entities },
  { value: 'locations', label: fixedEnglish('Locations'), group: 'content', icon: ELEMENT_ICONS.location },
  { value: 'items', label: fixedEnglish('Items'), group: 'content', icon: ELEMENT_ICONS.item },
  { value: 'traits', label: fixedEnglish('Traits'), group: 'content', icon: ELEMENT_ICONS.trait },
  { value: 'stats', label: fixedEnglish('Stats'), group: 'content', icon: ELEMENT_ICONS.stat },
  { value: 'effects', label: fixedEnglish('Effects'), group: 'combat', icon: ELEMENT_ICONS.effect },
  { value: 'skills', label: fixedEnglish('Skills'), group: 'combat', icon: ELEMENT_ICONS.skill },
  { value: 'dictionary', label: fixedEnglish('Dictionary'), group: 'vocabulary', icon: ELEMENT_ICONS.dictionary },
  { value: 'placeholders', label: fixedEnglish('Placeholders'), group: 'vocabulary', icon: ELEMENT_ICONS.placeholder, advancedOnly: true },
  { value: 'scripts', label: fixedEnglish('Scripts'), group: 'logic', icon: Code, advancedOnly: true },
  { value: 'tools', label: fixedEnglish('Tools'), group: 'logic', icon: Wrench, advancedOnly: true },
  { value: 'options', label: fixedEnglish('Options'), group: 'logic', icon: SlidersHorizontal },
] as const satisfies readonly WorldEditorTab[];
/* eslint-enable no-restricted-syntax */

export type WorldEditorTabId = (typeof WORLD_EDITOR_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function worldEditorTabLabel(tab: WorldEditorTabId): string {
  switch (tab) {
    case 'overview': return i18n.t(($) => $.game.editorTabs.worldEditor.overview);
    case 'openings': return i18n.t(($) => $.game.editorTabs.worldEditor.openings);
    case 'media': return i18n.t(($) => $.game.editorTabs.worldEditor.media);
    case 'entities': return i18n.t(($) => $.game.editorTabs.worldEditor.entities);
    case 'locations': return i18n.t(($) => $.game.editorTabs.worldEditor.locations);
    case 'items': return i18n.t(($) => $.game.editorTabs.worldEditor.items);
    case 'traits': return i18n.t(($) => $.game.editorTabs.worldEditor.traits);
    case 'stats': return i18n.t(($) => $.game.editorTabs.worldEditor.stats);
    case 'effects': return i18n.t(($) => $.game.editorTabs.worldEditor.effects);
    case 'skills': return i18n.t(($) => $.game.editorTabs.worldEditor.skills);
    case 'dictionary': return i18n.t(($) => $.game.editorTabs.worldEditor.dictionary);
    case 'placeholders': return i18n.t(($) => $.game.editorTabs.worldEditor.placeholders);
    case 'scripts': return i18n.t(($) => $.game.editorTabs.worldEditor.scripts);
    case 'tools': return i18n.t(($) => $.game.editorTabs.worldEditor.tools);
    case 'options': return i18n.t(($) => $.game.editorTabs.worldEditor.options);
  }
}

/** The tabs one editor mode shows. Simple drops the `advancedOnly` ones. */
export function editorTabsFor(advanced: boolean): WorldEditorTab[] {
  return withTabLabels(WORLD_EDITOR_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly)), worldEditorTabLabel);
}

// eslint-disable-next-line no-restricted-syntax -- a slot id, not text
const LANDING_SLOT_ID = 'landing';

export interface WorldEditorTabGroup {
  id: WorldEditorTabGroupId | typeof LANDING_SLOT_ID;
  /** Absent on the landing slot, which has no group name. */
  label?: string;
  tabs: WorldEditorTab[];
}

/** The slots one editor mode shows, each with its visible tabs: the landing slot of ungrouped tabs first, then
 *  the groups. Slots with no visible tab are dropped. */
export function editorTabGroupsFor(advanced: boolean): WorldEditorTabGroup[] {
  const tabs = editorTabsFor(advanced);
  const landing: WorldEditorTabGroup = { id: LANDING_SLOT_ID, tabs: tabs.filter((t) => !t.group) };
  const groups = WORLD_EDITOR_TAB_GROUPS.map((g) => ({
    id: g.id,
    label: worldEditorTabGroupLabel(g.id),
    tabs: tabs.filter((t) => t.group === g.id),
  }));
  return [landing, ...groups].filter((g) => g.tabs.length > 0);
}

/** The desktop list card's width below which the expanded rail would squeeze the widest list toolbar (Locations,
 *  324px with its whole placeholder) under its width. */
export const RAIL_ROOM_PX = 544;
