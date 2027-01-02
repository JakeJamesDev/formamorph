import { PATREON_OFFERS_ENABLED, SELF_UPDATE_ENABLED } from '@/lib/featureFlags';
import { i18n } from '@/i18n/instance';
import { formatResetTime } from '@/lib/resetTime';
import type { CantFit } from './hostedPromptCount';
import type { HostedState } from './hostedState';
import type { HostedPresetState } from './refusals';
import { hostedUnconfirmedReason } from './unconfirmedCopy';

/** What a state's action does. */
export type HostedAction = 'signIn' | 'privacy' | 'ageGate' | 'patreon' | 'update' | 'recheck' | 'switchBack';

export interface HostedStateAction { kind: HostedAction; label: string }

/** The reason and actions a preset state shows; null for a state that shows nothing. */
export interface HostedStateCopy {
  reason: string;
  /** The main action. */
  action: HostedStateAction | null;
  /** A second action, shown after the first. */
  extra?: HostedStateAction;
}

export const hostedSupportLabel = (): string => i18n.t(($) => $.game.hostedCopy.supportOnPatreon);
export const hostedSwitchBackLabel = (): string => i18n.t(($) => $.game.hostedCopy.switchBack);
export const hostedSeeTiersLabel = (): string => i18n.t(($) => $.game.hostedCopy.seeTiers);
export const hostedOpenInEditorLabel = (): string => i18n.t(($) => $.game.hostedCopy.openInWorldEditor);
export const openEngineSettingsLabel = (): string => i18n.t(($) => $.game.hostedCopy.openEngineSettings);

/** Where a request over the window was going: the opening turn, a turn at a location, or neither. */
export type CantFitSubject = { kind: 'opening' } | { kind: 'location'; name: string } | { kind: 'prompt' };

/** The two-sentence message for a request over its window: what it needs, then what the source's window holds. */
export function cantFitText(subject: CantFitSubject, over: CantFit): string {
  const counts = { estimate: over.estimate, window: over.window };
  if (over.source === 'hosted') {
    switch (subject.kind) {
      case 'opening': return i18n.t(($) => $.game.hostedCopy.cantFitOpening, counts);
      case 'location': return i18n.t(($) => $.game.hostedCopy.cantFitLocation, { ...counts, location: subject.name });
      case 'prompt': return i18n.t(($) => $.game.hostedCopy.cantFitPrompt, counts);
    }
  }
  const needs = subject.kind === 'opening' ? i18n.t(($) => $.game.hostedCopy.cantFitOpeningExact, counts)
    : subject.kind === 'location' ? i18n.t(($) => $.game.hostedCopy.cantFitLocationExact, { ...counts, location: subject.name })
    : i18n.t(($) => $.game.hostedCopy.cantFitPromptExact, counts);
  const room = over.source === 'engine'
    ? i18n.t(($) => $.game.hostedCopy.cantFitEngineRoom, counts)
    : i18n.t(($) => $.game.hostedCopy.cantFitEndpointRoom, counts);
  return `${needs} ${room}`;
}

const action = (kind: HostedAction, label: () => string): HostedStateAction => ({ kind, get label() { return label(); } });
const recheck = () => action('recheck', () => i18n.t(($) => $.game.hostedCopy.checkAgain));
const support = () => (PATREON_OFFERS_ENABLED ? action('patreon', hostedSupportLabel) : null);
const switchBack = () => action('switchBack', hostedSwitchBackLabel);

/** The copy of a state, read in the UI Language of the call. */
function copyOf(state: HostedPresetState): HostedStateCopy | null {
  switch (state) {
    case 'ready':
    case 'warned':
      return null;
    case 'signed-out':
      return { reason: i18n.t(($) => $.game.hostedCopy.reasons.signedOut), action: action('signIn', () => i18n.t(($) => $.game.hostedCopy.signIn)) };
    case 'privacy-required':
      return {
        reason: i18n.t(($) => $.game.hostedCopy.reasons.privacyRequired),
        action: action('privacy', () => i18n.t(($) => $.game.hostedCopy.reviewPolicy)),
      };
    case 'suspended':
      return { reason: i18n.t(($) => $.game.hostedCopy.reasons.suspended), action: null };
    case 'age-gate':
      return { reason: i18n.t(($) => $.game.hostedCopy.reasons.ageGate), action: action('ageGate', () => i18n.t(($) => $.game.hostedCopy.confirmAge)) };
    case 'locked':
      return { reason: i18n.t(($) => $.game.hostedCopy.reasons.locked), action: support() };
    case 'exhausted':
      return { reason: i18n.t(($) => $.game.hostedCopy.reasons.exhausted), action: switchBack(), extra: support() ?? undefined };
    case 'paused':
      return { reason: i18n.t(($) => $.game.hostedCopy.reasons.paused), action: recheck() };
    case 'unconfirmed':
      return { reason: hostedUnconfirmedReason(), action: recheck(), extra: switchBack() };
    case 'outdated':
      return { reason: i18n.t(($) => $.game.hostedCopy.reasons.outdated), action: SELF_UPDATE_ENABLED ? action('update', () => i18n.t(($) => $.game.hostedCopy.update)) : null };
    case 'unavailable':
      return { reason: i18n.t(($) => $.game.hostedCopy.reasons.unavailable), action: recheck() };
  }
}

/** The copy of a state. `resetAt` adds the local reset time to the exhausted reason. */
export function hostedStateCopy(state: HostedPresetState, resetAt?: string | null): HostedStateCopy | null {
  const copy = copyOf(state);
  if (state !== 'exhausted' || !copy) return copy;
  const date = formatResetTime(resetAt ?? null);
  return date ? { ...copy, reason: i18n.t(($) => $.game.hostedCopy.reasons.exhaustedComesBack, { date }) } : copy;
}

/** The allowance lines in AI settings; null when the state holds no usage. */
export interface HostedUsageCopy {
  tier: string;
  used: string;
  turnsLeft: string | null;
  resets: string | null;
}

export function hostedUsageCopy(hosted: HostedState | null, tierLabel: string | null): HostedUsageCopy | null {
  if (!hosted || hosted.percentUsed === null || !tierLabel) return null;
  const date = formatResetTime(hosted.resetAt);
  return {
    tier: tierLabel,
    used: i18n.t(($) => $.game.hostedCopy.used, { percent: Math.min(100, Math.round(hosted.percentUsed)) }),
    turnsLeft: hosted.turnsLeft === null || hosted.percentUsed >= 100
      ? null
      : i18n.t(($) => $.game.hostedCopy.turnsLeft, { count: Math.max(0, Math.floor(hosted.turnsLeft)) }),
    resets: date ? i18n.t(($) => $.game.hostedCopy.resets, { date }) : null,
  };
}

/** A threshold notice's text. */
export function hostedWarningText(threshold: number, hosted: HostedState | null): string {
  const date = formatResetTime(hosted?.resetAt ?? null);
  return date
    ? i18n.t(($) => $.game.hostedCopy.warningResets, { threshold, date })
    : i18n.t(($) => $.game.hostedCopy.warning, { threshold });
}
