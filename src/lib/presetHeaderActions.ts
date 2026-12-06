import { Maximize2, Pencil, RotateCcw, Trash2, type LucideIcon } from 'lucide-react';
import { ActionIcon } from '@/lib/actionIcons';
import { i18n } from '@/i18n/instance';

/** One action in a preset header. The desktop row and the narrow overflow menu render the same list. */
export interface PresetHeaderAction {
  key: 'duplicate' | 'rename' | 'import' | 'export' | 'publish' | 'fullscreen' | 'reset' | 'delete';
  /** The accessible name and the menu text. */
  label: string;
  /** The tooltip, when it says more than the label. */
  tip?: string;
  icon: LucideIcon;
  section: 'file' | 'destructive';
  run: () => void;
  /** Asked before `run`. The header owns the dialog and returns focus to its opener on cancel. */
  confirm?: { title: string; description: string };
}

/** A destructive handler and the confirm text that names what it changes. */
export interface ConfirmedHandler {
  run: () => void;
  description: string;
  /** Replaces the action's default confirm title. */
  title?: string;
}

/** The handlers, each already bound to the active preset. An absent handler removes its action. */
export interface PresetHeaderHandlers {
  duplicate?: () => void;
  rename?: () => void;
  import?: () => void;
  export?: () => void;
  publish?: () => void;
  /** The panel's way into full screen. Dropped while `active`: the window's corner button is the way out. */
  fullscreen?: { active: boolean; toggle: () => void };
  /** A plain handler resets with no confirm, for a surface whose Undo or Cancel reverts it. */
  reset?: ConfirmedHandler | (() => void);
  delete?: ConfirmedHandler;
}

type ActionDef = Omit<PresetHeaderAction, 'run' | 'confirm'> & { confirmTitle?: string };

// Menu order: file actions, then destructive.
const actionDefs: ActionDef[] = [
  { key: 'duplicate', get label() { return i18n.t(($) => $.game.presetHeaderActions.duplicate); }, icon: ActionIcon.copy, section: 'file' },
  { key: 'rename', get label() { return i18n.t(($) => $.game.presetHeaderActions.rename); }, icon: Pencil, section: 'file' },
  { key: 'import', get label() { return i18n.t(($) => $.game.presetHeaderActions.import); }, icon: ActionIcon.import, section: 'file' },
  { key: 'export', get label() { return i18n.t(($) => $.game.presetHeaderActions.export); }, icon: ActionIcon.export, section: 'file' },
  { key: 'publish', get label() { return i18n.t(($) => $.game.presetHeaderActions.publish); }, icon: ActionIcon.publish, section: 'file' },
  { key: 'fullscreen', get label() { return i18n.t(($) => $.game.presetHeaderActions.fullscreen); }, icon: Maximize2, section: 'file' },
  {
    key: 'reset', get label() { return i18n.t(($) => $.game.presetHeaderActions.reset); }, icon: RotateCcw, section: 'destructive',
    get confirmTitle() { return i18n.t(($) => $.game.presetHeaderActions.resetTitle); },
  },
  {
    key: 'delete', get label() { return i18n.t(($) => $.game.presetHeaderActions.delete); }, icon: Trash2, section: 'destructive',
    get confirmTitle() { return i18n.t(($) => $.game.presetHeaderActions.deleteTitle); },
  },
];

// A built-in preset updates with each release, so it keeps only the actions that leave it unchanged.
const builtInKeys = new Set<PresetHeaderAction['key']>(['duplicate', 'import', 'export', 'fullscreen']);

/** The header actions in menu order, for the handlers the surface passes. */
export function presetHeaderActions(builtIn: boolean, h: PresetHeaderHandlers): PresetHeaderAction[] {
  const actions: PresetHeaderAction[] = [];
  for (const { confirmTitle, ...def } of actionDefs) {
    if (builtIn && !builtInKeys.has(def.key)) continue;
    const handler = h[def.key];
    if (!handler) continue;
    if (typeof handler === 'function') actions.push({ ...def, run: handler });
    else if ('toggle' in handler) { if (!handler.active) actions.push({ ...def, run: handler.toggle }); }
    else if (confirmTitle) {
      actions.push({ ...def, run: handler.run, confirm: { title: handler.title ?? confirmTitle, description: handler.description } });
    }
  }
  return actions;
}
