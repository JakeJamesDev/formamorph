import { i18n } from '@/i18n/instance';
import { fixedEnglish } from '@/lib/fixedEnglish';
import { Database, MessageSquareText, Monitor, Plug, ScrollText, Wrench } from 'lucide-react';

/** The top-level Settings tabs, in order. Single source of truth: `SettingsModal`'s TabsList renders from
 *  this, and the dev-router coverage ledger (`DEV_MODAL_TABS.settings`) is guarded against it in
 *  `devRouter.test.ts` — so a tab added or renamed here without covering it there fails the test.
 *
 *  Tabs divide by *what a setting affects*, so a new setting's home is decidable without knowing where
 *  the code for it lives: what you see or hear, what the AI produces, what it connects to, and the
 *  housekeeping that touches stored data. */
/* eslint-disable no-restricted-syntax -- `group` holds Sections bar ids, not text */
export const SETTINGS_TABS = [
  { value: 'display', label: fixedEnglish('Display'), icon: Monitor, group: 'play' },
  { value: 'output', label: fixedEnglish('Output'), icon: ScrollText, group: 'play' },
  // Prompts sits next to Output because it is the same subject at a lower level: Output decides which
  // passes run, Prompts is the text each one sends.
  { value: 'prompts', label: fixedEnglish('Prompts'), icon: MessageSquareText, group: 'ai', advancedOnly: true },
  // Tools belong to the same preset as the prompts that offer them.
  { value: 'tools', label: fixedEnglish('Tools'), icon: Wrench, group: 'ai', advancedOnly: true },
  { value: 'endpoints', label: fixedEnglish('Endpoints'), icon: Plug, group: 'ai' },
  { value: 'data', label: fixedEnglish('Data'), icon: Database, group: 'data' },
] as const;
/* eslint-enable no-restricted-syntax */

type SettingsTabGroup = (typeof SETTINGS_TABS)[number]['group'];
const tabGroups: readonly SettingsTabGroup[] = ['play', 'ai', 'data'];

/** Every tab id, so a caller asking Settings to open somewhere is compile-checked against this list. */
export type SettingsTabId = (typeof SETTINGS_TABS)[number]['value'];

/** The tab name the player reads; `label` stays fixed English for the surface labels. */
export function settingsTabLabel(tab: SettingsTabId): string {
  switch (tab) {
    case 'display': return i18n.t(($) => $.settings.tabs.display);
    case 'output': return i18n.t(($) => $.settings.tabs.output);
    case 'prompts': return i18n.t(($) => $.settings.tabs.prompts);
    case 'tools': return i18n.t(($) => $.settings.tabs.tools);
    case 'endpoints': return i18n.t(($) => $.settings.tabs.endpoints);
    case 'data': return i18n.t(($) => $.settings.tabs.data);
  }
}

/** Narrows a hash-supplied tab name (the dev-router's `tab=…`) to a real tab, or nothing. A typo there
 *  should leave Settings on its default tab rather than blank the panel. */
export function asSettingsTab(value: string | undefined): SettingsTabId | undefined {
  return SETTINGS_TABS.some((t) => t.value === value) ? value as SettingsTabId : undefined;
}

/** The Endpoints tab's own tabs, in order. `route` is the dev-router `subtab=…` name and the surface id. */
export const SETTINGS_ENDPOINT_TABS = [
  { value: 'text-endpoint', route: 'text', label: fixedEnglish('Text') },
  { value: 'img-endpoint', route: 'image', label: fixedEnglish('Image') },
  { value: 'img-tagprompt', route: 'tagPrompt', label: fixedEnglish('Tag Prompt'), advancedOnly: true, needsImageGen: true },
] as const;

export type SettingsEndpointTab = (typeof SETTINGS_ENDPOINT_TABS)[number]['value'];

/** The Endpoints tab name the player reads; `label` stays fixed English for the surface labels. */
export function settingsEndpointTabLabel(tab: SettingsEndpointTab): string {
  switch (tab) {
    case 'text-endpoint': return i18n.t(($) => $.settings.endpointTabs.text);
    case 'img-endpoint': return i18n.t(($) => $.settings.endpointTabs.image);
    case 'img-tagprompt': return i18n.t(($) => $.settings.endpointTabs.tagPrompt);
  }
}

/* eslint-disable no-restricted-syntax -- a surface route and a tab request id */
/** The Endpoints route that opens the Text tab on the built-in engine's panel, whatever preset is active. */
export const ENGINE_LANDING_ROUTE = 'engine';
/** The Endpoints request for that landing. */
export const ENGINE_LANDING_TAB = 'engine-landing';
/* eslint-enable no-restricted-syntax */
/** Every route the Endpoints ledger names: its tabs, then the engine landing, which has no tab of its own. */
export const SETTINGS_ENDPOINT_ROUTES = [...SETTINGS_ENDPOINT_TABS.map((t) => t.route), ENGINE_LANDING_ROUTE];

/** Maps a dev-router `subtab=…` name to its Endpoints tab, or to the engine landing. */
export function endpointTabForRoute(route: string | undefined): SettingsEndpointTab | typeof ENGINE_LANDING_TAB | undefined {
  if (route === ENGINE_LANDING_ROUTE) return ENGINE_LANDING_TAB;
  return SETTINGS_ENDPOINT_TABS.find((t) => t.route === route)?.value;
}

/** The Endpoints tabs one settings mode shows, with the names the player reads. Simple drops the `advancedOnly` ones; image generation off
 *  drops the `needsImageGen` ones. */
export function endpointTabsFor(advanced: boolean, imageGenOn: boolean) {
  return SETTINGS_ENDPOINT_TABS.filter((t) =>
    (advanced || !('advancedOnly' in t && t.advancedOnly)) && (imageGenOn || !('needsImageGen' in t && t.needsImageGen)))
    .map((t) => ({ ...t, label: settingsEndpointTabLabel(t.value) }));
}

/** The tabs one settings mode shows, with the names the player reads. Simple drops the `advancedOnly` ones. */
export function settingsTabsFor(advanced: boolean) {
  return SETTINGS_TABS.filter((t) => advanced || !('advancedOnly' in t && t.advancedOnly))
    .map((t) => ({ ...t, label: settingsTabLabel(t.value) }));
}

/** The tabs one settings mode shows, split into the Sections bar's groups. */
export function settingsTabGroupsFor(advanced: boolean) {
  const tabs = settingsTabsFor(advanced);
  return tabGroups.map((id) => ({ id, tabs: tabs.filter((t) => t.group === id) }));
}
