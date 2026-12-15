/**
 * The Supporter Copy rule: which actions a Supporter Copy world or library entry allows. Every surface reads
 * it; a blocked action stays visible and disabled, with the reason as its tooltip.
 */
import { i18n } from '@/i18n/instance';
import type { LibrarySupporterCopyMarker, SupporterCopyMarker } from '@/types';

/** Every action the rule answers. `addToWorld` names the world an entry would be added to. */
export type SupporterCopyAction =
  | 'exportWorld'
  | 'exportEntity'
  | 'exportDictionary'
  | 'exportSave'
  | 'exportAiContext'
  | 'duplicate'
  | 'publish'
  | 'downloadMedia'
  | 'backup'
  | 'crashExport'
  | 'saveToLibrary'
  | 'optimizeImages'
  | { addToWorld: string };

/** A world or a library entry, as far as the rule reads it. */
export type SupporterCopyTarget =
  | { supporterCopy?: SupporterCopyMarker | LibrarySupporterCopyMarker | null }
  | null
  | undefined;

const isEntryMarker = (marker: SupporterCopyMarker): marker is LibrarySupporterCopyMarker =>
  typeof (marker as Partial<LibrarySupporterCopyMarker>).sourceWorldId === 'string';

type NamedAction = Exclude<SupporterCopyAction, object>;

function worldReason(action: NamedAction): string | null {
  switch (action) {
    case 'exportWorld':
    case 'crashExport':
      return i18n.t(($) => $.shared.supporterCopy.world.exportWorld);
    case 'exportEntity': return i18n.t(($) => $.shared.supporterCopy.world.exportEntity);
    case 'exportDictionary': return i18n.t(($) => $.shared.supporterCopy.world.exportDictionary);
    case 'exportSave': return i18n.t(($) => $.shared.supporterCopy.world.exportSave);
    case 'exportAiContext': return i18n.t(($) => $.shared.supporterCopy.world.exportAiContext);
    case 'duplicate': return i18n.t(($) => $.shared.supporterCopy.world.duplicate);
    case 'publish': return i18n.t(($) => $.shared.supporterCopy.world.publish);
    case 'downloadMedia': return i18n.t(($) => $.shared.supporterCopy.world.downloadMedia);
    case 'backup': return i18n.t(($) => $.shared.supporterCopy.world.backup);
    case 'optimizeImages': return i18n.t(($) => $.shared.supporterCopy.world.optimizeImages);
    case 'saveToLibrary': return null;
  }
}

function entryReason(action: NamedAction): string | null {
  switch (action) {
    // A library editor's AI Context trace holds the item's whole page.
    case 'exportEntity':
    case 'exportDictionary':
    case 'exportAiContext':
      return i18n.t(($) => $.shared.supporterCopy.entry.exportContent);
    case 'duplicate': return i18n.t(($) => $.shared.supporterCopy.entry.duplicate);
    case 'publish': return i18n.t(($) => $.shared.supporterCopy.entry.publish);
    case 'downloadMedia': return i18n.t(($) => $.shared.supporterCopy.entry.downloadMedia);
    case 'backup': return i18n.t(($) => $.shared.supporterCopy.entry.backup);
    case 'exportWorld':
    case 'exportSave':
    case 'crashExport':
    case 'optimizeImages':
    case 'saveToLibrary':
      return null;
  }
}

/**
 * Why `action` is blocked on `target`, or null when it is allowed.
 *
 * @param target - A stored world or library entry; one without a marker allows everything
 * @param action - The action asked about
 */
export function supporterCopyBlock(target: SupporterCopyTarget, action: SupporterCopyAction): string | null {
  const marker = target?.supporterCopy;
  if (!marker) return null;
  const entry = isEntryMarker(marker);
  if (typeof action === 'object') {
    return entry && action.addToWorld !== marker.sourceWorldId ? i18n.t(($) => $.shared.supporterCopy.addElsewhere) : null;
  }
  return entry ? entryReason(action) : worldReason(action);
}

/** The Patreon Mark's tooltip on a Supporter Copy's card. */
export const supporterWorldTip = (): string => i18n.t(($) => $.shared.supporterCopy.worldTip);

/** The reason shown while a world's marker is still being read. */
const supporterCopyReading = (): string => i18n.t(($) => $.shared.supporterCopy.reading);

/**
 * Why `action` is blocked on an open world whose marker may still be unread. Unread blocks, so nothing leaves
 * the app before the answer.
 *
 * @param marker - The open world's marker: undefined while unread, null for a plain world
 */
export function openWorldBlock(marker: SupporterCopyMarker | null | undefined, action: SupporterCopyAction): string | null {
  return marker === undefined ? supporterCopyReading() : supporterCopyBlock({ supporterCopy: marker }, action);
}

/**
 * Why `action` is blocked in play: the open world's marker or the loaded save's carried one, whichever blocks.
 *
 * @param open - The open world's marker: undefined while unread, null for a plain world
 * @param carried - The marker a loaded save carried, null for a plain save
 */
export function playBlock(open: SupporterCopyMarker | null | undefined, carried: SupporterCopyMarker | null, action: SupporterCopyAction): string | null {
  return openWorldBlock(open, action) ?? supporterCopyBlock({ supporterCopy: carried }, action);
}

/** Whether `action` is allowed on `target`. */
export const supporterCopyAllows = (target: SupporterCopyTarget, action: SupporterCopyAction): boolean =>
  supporterCopyBlock(target, action) === null;
