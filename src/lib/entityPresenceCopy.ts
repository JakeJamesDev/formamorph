import { i18n } from '@/i18n/instance';
import type { PickMode } from '@/lib/entityPicking';

/** The labels and help lines of the Known In control and the canvas pick modes, shared by every surface that
 *  shows them. */

export type KnownInChoice = 'nearby' | 'nowhere' | 'picked';

export const KNOWN_IN_LABEL: Record<KnownInChoice, string> = {
  get nearby() { return i18n.t(($) => $.editor.entityPresenceCopy.knownIn.nearby); },
  get nowhere() { return i18n.t(($) => $.editor.entityPresenceCopy.knownIn.nowhere); },
  get picked() { return i18n.t(($) => $.editor.entityPresenceCopy.knownIn.picked); },
};

/** The ⓘ body beside Known In. */
export const knownInInfo = (): string => i18n.t(($) => $.editor.entityPresenceCopy.knownInInfo);

export const PICK_MODE_HELP: Record<PickMode, string> = {
  get locations() { return i18n.t(($) => $.editor.entityPresenceCopy.pickModeHelp.locations); },
  get knownIn() { return i18n.t(($) => $.editor.entityPresenceCopy.pickModeHelp.knownIn); },
};

export const pickedInFullScreenHelp = (): string => i18n.t(($) => $.editor.entityPresenceCopy.pickedInFullScreenHelp);

export const routineMapHelp = (): string => i18n.t(($) => $.editor.entityPresenceCopy.routineMapHelp);
