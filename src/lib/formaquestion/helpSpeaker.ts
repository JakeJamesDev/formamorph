/**
 * The lines of the Ask tab that name who answers. With the Mascot on they say her name; off, they say
 * "your AI". The name is the active preset's, so a custom card reads as itself.
 */
import { i18n } from '@/i18n/instance';
import type { HelpSettings } from './helpSettings';
import type { HelpStage } from './helpSession';
import { activeMascotPreset } from './mascotPresets';

/** Who answers: the active mascot's name while the Mascot is on, else null for the generic lines. */
export const speakerName = (settings: Pick<HelpSettings, 'mascot' | 'mascotPresets'>): string | null =>
  (settings.mascot ? activeMascotPreset(settings.mascotPresets).name : null);

/** The wait line of each stage, under the question until its answer text starts. */
function stageLineUnnamed(stage: HelpStage): string {
  switch (stage) {
    case 'checking': return i18n.t(($) => $.game.formaquestion.stage.checking);
    case 'searching': return i18n.t(($) => $.game.formaquestion.stage.searching);
    case 'picking': return i18n.t(($) => $.game.formaquestion.stage.picking);
    case 'waiting': return i18n.t(($) => $.game.formaquestion.stage.waiting);
    case 'lookingUp': return i18n.t(($) => $.game.formaquestion.stage.lookingUp);
  }
}

/** The wait line of `stage`, with her as the actor of each. The guide search is the app's own work, so it never takes her name. */
export function stageLine(stage: HelpStage, who: string | null): string {
  if (who === null) return stageLineUnnamed(stage);
  switch (stage) {
    case 'checking': return i18n.t(($) => $.game.formaquestion.stage.checkingNamed, { who });
    case 'searching': return stageLineUnnamed('searching');
    case 'picking': return i18n.t(($) => $.game.formaquestion.stage.pickingNamed, { who });
    // The same words as the Thinking header, so a reasoning model's start moves the line, not the text.
    case 'waiting': return i18n.t(($) => $.game.formaquestion.thinkingNamed, { who });
    case 'lookingUp': return i18n.t(($) => $.game.formaquestion.stage.lookingUpNamed, { who });
  }
}

/** The line that stands in for an answer that never came, or stopped short. No AI connected is about the endpoint, never her. */
export function fallbackLine(status: 'no-ai' | 'failed', partial: boolean, matched: boolean, who: string | null): string {
  if (status === 'no-ai') {
    return matched ? i18n.t(($) => $.game.formaquestion.fallback.noAiMatched) : i18n.t(($) => $.game.formaquestion.fallback.noAi);
  }
  if (partial) {
    if (who === null) {
      return matched
        ? i18n.t(($) => $.game.formaquestion.fallback.unfinishedMatched)
        : i18n.t(($) => $.game.formaquestion.fallback.unfinished);
    }
    return matched
      ? i18n.t(($) => $.game.formaquestion.fallback.unfinishedNamedMatched, { who })
      : i18n.t(($) => $.game.formaquestion.fallback.unfinishedNamed, { who });
  }
  if (who === null) {
    return matched
      ? i18n.t(($) => $.game.formaquestion.fallback.noAnswerMatched)
      : i18n.t(($) => $.game.formaquestion.fallback.noAnswer);
  }
  return matched
    ? i18n.t(($) => $.game.formaquestion.fallback.noAnswerNamedMatched, { who })
    : i18n.t(($) => $.game.formaquestion.fallback.noAnswerNamed, { who });
}

/** The empty conversation's invitation. */
export const emptyRoomLine = (who: string | null): string => (who === null
  ? i18n.t(($) => $.game.formaquestion.emptyRoom)
  : i18n.t(($) => $.game.formaquestion.emptyRoomNamed, { who }));

/** The Thinking header: while the model reasons, then the time it took. */
export function thinkingLine(active: boolean, ms: number, who: string | null): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (who === null) {
    return active ? i18n.t(($) => $.game.formaquestion.thinking) : i18n.t(($) => $.game.formaquestion.thoughtFor, { seconds });
  }
  return active
    ? i18n.t(($) => $.game.formaquestion.thinkingNamed, { who })
    : i18n.t(($) => $.game.formaquestion.thoughtForNamed, { who, seconds });
}
