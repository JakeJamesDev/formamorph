import type { AIRequestType } from '@/types';
import { Copy, Dices, Headphones, ImagePlus, ListRestart, Pencil, RefreshCw, Undo2, type LucideIcon } from 'lucide-react';
import { StatIcon } from '@/lib/elementIcons';
import { i18n } from '@/i18n/instance';

/** One action on a Chat bubble. The icon row and the bubble menu both render the same list. */
export interface BubbleAction {
  key: string;
  label: string;
  icon: LucideIcon;
  section: 'generate' | 'content' | 'destructive';
  disabled?: boolean;
  /** The action's own job is running, so its icon shows a spinner. */
  spinning?: boolean;
  /** Listed under the row's More icon and in the menu, not as a row icon. */
  menuOnly?: boolean;
  run: () => void;
  /** The model request this action sends, which names its endpoint. */
  request?: AIRequestType;
  /** Where that request goes ("Sends to …"), filled in by the surface that knows the settings. */
  endpoint?: string;
}

/** What one bubble's actions depend on. */
export interface BubbleState {
  isLatest: boolean;
  /** The turn is still streaming. */
  live: boolean;
  /** A reply is in flight. */
  busy: boolean;
  hasImage: boolean;
  canRegenStats: boolean;
  sceneImagesAvailable: boolean;
  sceneJob: 'tags' | 'image' | null;
  ttsLoaded: boolean;
  ttsGenerating: boolean;
}

/** The handlers, each already bound to the bubble's own turn. */
export interface BubbleActionHandlers {
  regenerate: () => void;
  regenerateStats: () => void;
  sceneImage: () => void;
  sceneTags: () => void;
  edit: () => void;
  textToSpeech: () => void;
  regenerateAudio: () => void;
  copy: () => void;
  rewind: () => void;
}

/**
 * The actions of one narration bubble, in menu order: generate, content, then destructive. The latest turn
 * gets the regenerate actions; a past turn gets Rewind to Here. A live turn gets none.
 */
export function bubbleActions(state: BubbleState, h: BubbleActionHandlers): BubbleAction[] {
  if (state.live) return [];
  const { busy, sceneJob } = state;
  const sceneBlocked = busy || sceneJob !== null;
  const actions: BubbleAction[] = [];
  if (state.isLatest) {
    actions.push({ key: 'regenerate', request: 'narration', label: i18n.t(($) => $.game.bubbleActions.regenerateNarration), icon: RefreshCw, section: 'generate', disabled: busy, run: h.regenerate });
    if (state.canRegenStats) {
      // A running scene render holds the graphics card, and the re-roll keeps the turn its picture belongs to.
      actions.push({ key: 'stats', request: 'statUpdates', label: i18n.t(($) => $.game.bubbleActions.regenerateStats), icon: StatIcon, section: 'generate', disabled: sceneBlocked, menuOnly: true, run: h.regenerateStats });
    }
  }
  if (state.sceneImagesAvailable) {
    if (!state.hasImage) {
      actions.push({ key: 'image', label: i18n.t(($) => $.game.bubbleActions.generateSceneImage), icon: ImagePlus, section: 'generate', disabled: sceneBlocked, spinning: sceneJob === 'image', menuOnly: true, run: h.sceneImage });
    }
    actions.push({ key: 'tags', request: 'sceneTags', label: i18n.t(($) => $.game.bubbleActions.writeSceneTags), icon: Dices, section: 'generate', disabled: sceneBlocked, spinning: sceneJob === 'tags', menuOnly: true, run: h.sceneTags });
  }
  actions.push({ key: 'edit', label: i18n.t(($) => $.game.bubbleActions.edit), icon: Pencil, section: 'content', run: h.edit });
  // The TTS modal reads the latest turn's text, so only the latest bubble offers it.
  if (state.isLatest) actions.push({ key: 'tts', label: i18n.t(($) => $.game.bubbleActions.textToSpeech), icon: Headphones, section: 'content', run: h.textToSpeech });
  actions.push({ key: 'copy', label: i18n.t(($) => $.game.bubbleActions.copyText), icon: Copy, section: 'content', run: h.copy });
  if (state.ttsLoaded) {
    actions.push({ key: 'regenerateAudio', label: i18n.t(($) => $.game.bubbleActions.regenerateAudio), icon: RefreshCw, section: 'content', disabled: state.ttsGenerating, spinning: state.ttsGenerating, menuOnly: true, run: h.regenerateAudio });
  }
  if (!state.isLatest) {
    actions.push({ key: 'rewind', label: i18n.t(($) => $.game.bubbleActions.rewindToHere), icon: Undo2, section: 'destructive', disabled: busy, run: h.rewind });
  }
  return actions;
}

/** The actions of the player's action bubble. It has no icon row, so every action is menu-only. */
export function playerBubbleActions(
  state: { live: boolean; busy: boolean; empty: boolean },
  h: { edit: () => void; copy: () => void },
): BubbleAction[] {
  if (state.live) return [];
  return [
    { key: 'edit', label: i18n.t(($) => $.game.bubbleActions.edit), icon: Pencil, section: 'content', disabled: state.busy, menuOnly: true, run: h.edit },
    { key: 'copy', label: i18n.t(($) => $.game.bubbleActions.copyText), icon: Copy, section: 'content', disabled: state.empty, menuOnly: true, run: h.copy },
  ];
}

/**
 * The actions of the latest turn's choices block. `canRegenerate` is false when the choices request is off.
 * With no choice to show, the action waits for an idle turn, so it never stands alone under a streaming reply.
 */
export function choicesActions(
  state: { canRegenerate: boolean; hasChoices: boolean; busy: boolean; regenerating: boolean },
  regenerate: () => void,
): BubbleAction[] {
  if (!state.canRegenerate) return [];
  if (!state.hasChoices && state.busy && !state.regenerating) return [];
  return [{
    key: 'regenerateChoices', request: 'choices', label: i18n.t(($) => $.game.bubbleActions.regenerateChoices), icon: ListRestart, section: 'generate',
    disabled: state.busy, spinning: state.regenerating, run: regenerate,
  }];
}

const sectionOrder: BubbleAction['section'][] = ['generate', 'content', 'destructive'];

/** The actions as menu sections: generate, content, then destructive, with the empty ones dropped. */
export function menuSections(actions: BubbleAction[]): BubbleAction[][] {
  return sectionOrder.map((section) => actions.filter((a) => a.section === section)).filter((group) => group.length > 0);
}

/** `actions` with each request's endpoint line filled in. */
export function withEndpoints(actions: BubbleAction[], tip: (kind: AIRequestType) => string): BubbleAction[] {
  return actions.map((a) => (a.request ? { ...a, endpoint: tip(a.request) || undefined } : a));
}
