import type { DocSection, DocsIndex } from '@/lib/docs/docsIndex';
import { createDocsLinkResolver, sectionWithId } from '@/lib/docs/docsReader';
import { surfaceHelpSection } from '@/lib/surface/surfaceHelp';
import { surfaceLabel } from '@/lib/surface/surfaceLabels';
import type { Surface } from '@/lib/surface/surfaceRegistry';
import { FOCUS_KINDS } from './focusKinds';
import type { HelpFocus } from './helpFocus';

/** What a help request knows of the screen the player asks from. */
export interface SurfaceHint {
  /** The Surface in player words, such as "Settings dialog, Display tab". */
  where: string;
  /** The docs section that explains it. */
  section: DocSection;
}

/** A focus with the name the request says it by. */
export type NamedFocus = Pick<HelpFocus, 'kind' | 'name'>;

/** The place in `surface.tabs` of the open tab of the focus's panel; -1 when that panel is not open. */
const focusTabAt = (surface: Surface, focus: NamedFocus | undefined): number => {
  if (!focus) return -1;
  const { ledgers, tabs } = FOCUS_KINDS[focus.kind];
  return surface.tabs.findLastIndex((tab) => tabs.some((id) => id === tab) || ledgers.some((ledger) => tab.startsWith(`${ledger}.`)));
};

/** The focus while its panel is open, or none. */
export const openFocus = (surface: Surface | null | undefined, focus: HelpFocus | undefined): HelpFocus | undefined =>
  (surface && focusTabAt(surface, focus) !== -1 ? focus : undefined);

/** The focus in player words, such as "stat Courage". The kind alone for an item with no name. */
export const focusWords = ({ kind, name }: NamedFocus): string => (name.trim() ? `${FOCUS_KINDS[kind].noun} ${name}` : FOCUS_KINDS[kind].noun);

/**
 * The open screen or dialog, then the open tabs, by label. The screen is left out under a dialog. The open tab
 * of the focus's panel names the focus, when the focus has a name.
 */
export function surfaceWords(surface: Surface, focus?: NamedFocus): string {
  const first = surface.dialog ? `${surfaceLabel(surface.dialog)} dialog` : surface.screen ? `${surfaceLabel(surface.screen)} screen` : '';
  const focusAt = focusTabAt(surface, focus);
  const tabs = surface.tabs.map((tab, at) => `${surfaceLabel(tab)} tab${focus?.name.trim() && at === focusAt ? ` of the ${focusWords(focus)}` : ''}`);
  return [first, ...tabs].filter(Boolean).join(', ');
}

/** The hint for the Surface open now. Null when a surface players never see is open, or no section explains it. */
export function surfaceHint(surface: Surface | undefined, index: DocsIndex, focus?: NamedFocus): SurfaceHint | null {
  if (!surface) return null;
  const id = surfaceHelpSection(surface, { resolve: createDocsLinkResolver(index) });
  const section = id && sectionWithId(index, id);
  return section ? { where: surfaceWords(surface, focus), section } : null;
}
