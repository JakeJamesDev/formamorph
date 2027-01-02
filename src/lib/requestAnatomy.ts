import { i18n } from '@/i18n/instance';
import type { ChatMessage, RequestMessage } from '@/types';
import { messageText } from '@/lib/aiRequest/imageParts';

/**
 * Request Anatomy: the labeled map of one assembled request.
 *
 * Every message a request sends is split into two kinds of **run** — *authored* text, owned by a
 * prompt-editor surface the player can type in, and *context*, which the app assembled around it. The runs
 * ride as a sidecar: a parallel structure aligned to the messages by index and offset, never a field on
 * {@link ChatMessage}. Nothing here can reach an endpoint, because nothing here is a message.
 *
 * A source names the *editor*, not the prompt: every pass has a System Prompt and most have a User Message,
 * so which prompt a run belongs to comes from the request's own type (see `promptJump`).
 *
 * Runs are built by joining labeled pieces ({@link tilePieces}), so a message's runs tile its content by
 * construction — the offsets cannot drift from the text they index.
 */

/** An editable prompt surface — one per editor a player can own text in. */
export type AnatomySource =
  | 'system-template'
  | 'user-template'
  | 'recap'
  | 'now'
  | 'recall'
  | 'direction'
  | 'action-list'
  | 'effects'
  | 'skills'
  | 'inline-plan'
  | 'turn-plan';

/**
 * What produced a context run the app assembled. A run a chip produced is identified by its token instead
 * (see {@link AnatomyRun.chip}), so nothing here is a catch-all for "whatever a chip injected".
 */
export type ContextLabel =
  | 'condensed'
  | 'notes'
  | 'recalled'
  | 'past-action'
  | 'past-narration'
  | 'action'
  | 'mode-directive'
  | 'turn-plan'
  | 'narration'
  | 'character-brief'
  | 'diary-brief'
  | 'intents'
  | 'scene-cast'
  | 'placeholder'
  | 'listed-actions'
  | 'held-effects'
  | 'skills';

/**
 * One run of a message's content. `source` is the editor whose field the run came out of — the text itself
 * when nothing else is set, or the template that placed the chip when `chip` is. `chip` is the affix-free
 * token, so the anatomy can draw the very chip the player placed. `contextLabel` names an assembled run.
 */
export interface AnatomyRun {
  start: number;
  end: number;
  source?: AnatomySource;
  chip?: string;
  /** The placement has a Header, even when its resolved value is empty. */
  section?: boolean;
  contextLabel?: ContextLabel;
}

/**
 * One request's runs. `system` indexes the system prompt as the caller assembled it; `messages[i]` indexes
 * the caller's message `i`. Both are ordered and non-overlapping. An empty list means "unlabeled" — what a
 * capture taken before this feature, or a pass that builds no sidecar, leaves behind.
 */
export interface RequestAnatomy {
  system: AnatomyRun[];
  messages: AnatomyRun[][];
}

/** A labeled piece of text on its way into a run. `glue` merges into its neighbor's run instead of
 *  claiming one — assembly joins (the blank line between a recap and its now-line) belong to the text they
 *  join, not to a run of their own. */
export interface AnatomyPiece {
  text: string;
  source?: AnatomySource;
  chip?: string;
  section?: boolean;
  contextLabel?: ContextLabel;
  /** Keeps a zero-width run when a parsed chip resolves to empty text. */
  preserveWhenEmpty?: boolean;
  glue?: boolean;
}

/** Content plus the runs that tile it exactly. */
export interface TiledRuns {
  content: string;
  runs: AnatomyRun[];
}

const sameLabel = (a: AnatomyPiece, b: AnatomyRun): boolean =>
  a.source === b.source && a.chip === b.chip && a.section === b.section && a.contextLabel === b.contextLabel;

/**
 * Join pieces into one string and the runs covering it. Empty pieces vanish unless their parsed chip needs
 * a zero-width run; adjacent pieces sharing a label merge into one run, and glue extends whichever run it
 * sits against (the previous one, or the next when it leads). The result always tiles: no gaps, no overlaps,
 * `end` of the last run = content length.
 */
export function tilePieces(pieces: AnatomyPiece[]): TiledRuns {
  let content = '';
  const runs: AnatomyRun[] = [];
  // Glue waiting for a run to attach to, when it arrives before any labeled piece.
  let leading = '';
  for (const piece of pieces) {
    const text = leading + piece.text;
    leading = '';
    if (!text) {
      if (piece.preserveWhenEmpty) runs.push({
        start: content.length,
        end: content.length,
        ...(piece.source ? { source: piece.source } : {}),
        ...(piece.chip ? { chip: piece.chip } : {}),
        ...(piece.section ? { section: true } : {}),
        ...(piece.contextLabel ? { contextLabel: piece.contextLabel } : {}),
      });
      continue;
    }
    if (piece.glue && runs.length === 0) {
      // Nothing to extend yet — hold it and let the next labeled piece's run open on it.
      leading = text;
      continue;
    }
    const start = content.length;
    content += text;
    const last = runs[runs.length - 1];
    if (piece.glue) {
      last.end = content.length;
      continue;
    }
    if (last && sameLabel(piece, last)) last.end = content.length;
    else runs.push({
      start,
      end: content.length,
      ...(piece.source ? { source: piece.source } : {}),
      ...(piece.chip ? { chip: piece.chip } : {}),
      ...(piece.section ? { section: true } : {}),
      ...(piece.contextLabel ? { contextLabel: piece.contextLabel } : {}),
    });
  }
  // Trailing glue with nothing after it still has to land somewhere, or the runs stop short of the content.
  if (leading) {
    const start = content.length;
    content += leading;
    const last = runs[runs.length - 1];
    if (last) last.end = content.length;
    else runs.push({ start, end: content.length });
  }
  return { content, runs };
}

/** Pieces with every run of three or more newlines cut to two, counted across piece boundaries, so a block
 *  chip that renders nothing leaves one blank line rather than two. */
export function collapseBlankLines(pieces: AnatomyPiece[]): AnatomyPiece[] {
  let newlines = 0;
  return pieces.map((piece) => {
    let text = '';
    for (const ch of piece.text) {
      newlines = ch === '\n' ? newlines + 1 : 0;
      if (newlines <= 2) text += ch;
    }
    return { ...piece, text };
  });
}

/** Drop trailing whitespace from a tiled result, clamping the runs to what survives (the same `trimEnd`
 *  the narration system prompt applies after rendering). */
export function trimEndTiled(tiled: TiledRuns): TiledRuns {
  const content = tiled.content.trimEnd();
  if (content.length === tiled.content.length) return tiled;
  const runs: AnatomyRun[] = [];
  for (const run of tiled.runs) {
    if (run.start >= content.length) {
      if (run.end === run.start) runs.push({ ...run, start: content.length, end: content.length });
      break;
    }
    runs.push({ ...run, end: Math.min(run.end, content.length) });
  }
  return { content, runs };
}

/** {@link trimEndTiled} at both ends. A run the trim erases is dropped; a zero-width run stays, at the start. */
export function trimTiled(tiled: TiledRuns): TiledRuns {
  const trimmed = trimEndTiled(tiled);
  const cut = trimmed.content.length - trimmed.content.trimStart().length;
  if (cut === 0) return trimmed;
  const runs: AnatomyRun[] = [];
  for (const run of trimmed.runs) {
    if (run.end > run.start && run.end <= cut) continue;
    runs.push({ ...run, start: Math.max(0, run.start - cut), end: Math.max(0, run.end - cut) });
  }
  return { content: trimmed.content.slice(cut), runs };
}

/** Whether `runs` cover `content` exactly — ordered, gapless, non-overlapping, ending at the end. The
 *  builders guarantee this; the tests assert it generically, and the viewer never assumes it (a capture
 *  from an older build has no runs at all). */
export function runsTile(content: string, runs: AnatomyRun[]): boolean {
  let at = 0;
  for (const run of runs) {
    if (run.start !== at || run.end < run.start) return false;
    at = run.end;
  }
  return at === content.length;
}

/** One message of a request, with its runs — the shape both anatomy surfaces render. */
export interface AnatomyBlock {
  role: ChatMessage['role'];
  content: string;
  runs: AnatomyRun[];
}

/**
 * Line up a captured request's wire messages with its sidecar. Wire message 0 is the system message the
 * request layer prepends, so it takes `anatomy.system`; the rest take `anatomy.messages` in order. A
 * message with no runs renders unlabeled, which is what a pre-anatomy capture gets for all of them.
 */
export function toAnatomyBlocks(messages: RequestMessage[], anatomy?: RequestAnatomy): AnatomyBlock[] {
  return messages.map((message, i) => ({
    role: message.role,
    content: messageText(message),
    runs: (i === 0 ? anatomy?.system : anatomy?.messages[i - 1]) ?? [],
  }));
}

/**
 * The two regions the anatomy draws, each block paired with its own index. Reading order is System Prompt
 * then Messages, which is not the order the blocks arrive in — anything numbering what the view draws
 * needs this rather than the array.
 */
export function anatomyRegions<T extends { role: AnatomyBlock['role'] }>(blocks: T[]): {
  system: (readonly [T, number])[];
  messages: (readonly [T, number])[];
} {
  const paired = blocks.map((block, i) => [block, i] as const);
  return {
    system: paired.filter(([block]) => block.role === 'system'),
    messages: paired.filter(([block]) => block.role !== 'system'),
  };
}

/** What each editor surface is called, so a run points at the field that owns it. */
export const SOURCE_LABELS: Readonly<Record<AnatomySource, string>> = {
  get 'system-template'() { return i18n.t(($) => $.game.requestAnatomyLib.sources.systemTemplate); },
  get 'user-template'() { return i18n.t(($) => $.game.requestAnatomyLib.sources.userTemplate); },
  get recap() { return i18n.t(($) => $.game.requestAnatomyLib.sources.recap); },
  get now() { return i18n.t(($) => $.game.requestAnatomyLib.sources.now); },
  get recall() { return i18n.t(($) => $.game.requestAnatomyLib.sources.recall); },
  get direction() { return i18n.t(($) => $.game.requestAnatomyLib.sources.direction); },
  get 'action-list'() { return i18n.t(($) => $.game.requestAnatomyLib.sources.actionList); },
  get effects() { return i18n.t(($) => $.game.requestAnatomyLib.sources.effects); },
  get skills() { return i18n.t(($) => $.game.requestAnatomyLib.sources.skills); },
  get 'inline-plan'() { return i18n.t(($) => $.game.requestAnatomyLib.sources.inlinePlan); },
  get 'turn-plan'() { return i18n.t(($) => $.game.requestAnatomyLib.sources.turnPlan); },
};

/** What each assembled run is called on its chip — short and title-case, so a chip stays pill-sized. */
export const CONTEXT_LABELS: Readonly<Record<ContextLabel, string>> = {
  get condensed() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.condensed); },
  get notes() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.notes); },
  get recalled() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.recalled); },
  get 'past-action'() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.pastAction); },
  get 'past-narration'() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.pastNarration); },
  get action() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.action); },
  get 'mode-directive'() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.modeDirective); },
  get 'turn-plan'() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.turnPlan); },
  get narration() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.narration); },
  get 'character-brief'() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.characterBrief); },
  get 'diary-brief'() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.diaryBrief); },
  get intents() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.intents); },
  get 'scene-cast'() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.sceneCast); },
  get placeholder() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.placeholder); },
  get 'listed-actions'() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.listedActions); },
  get 'held-effects'() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.heldEffects); },
  get skills() { return i18n.t(($) => $.game.requestAnatomyLib.contextLabels.skills); },
};

/** What each assembled run is, in the player's own words — the chip's tooltip. One sentence each, so a
 *  jump tooltip can add its own sentence after a period. */
export const CONTEXT_HINTS: Readonly<Record<ContextLabel, string>> = {
  get condensed() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.condensed); },
  get notes() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.notes); },
  get recalled() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.recalled); },
  get 'past-action'() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.pastAction); },
  get 'past-narration'() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.pastNarration); },
  get action() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.action); },
  get 'mode-directive'() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.modeDirective); },
  get 'turn-plan'() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.turnPlan); },
  get narration() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.narration); },
  get 'character-brief'() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.characterBrief); },
  get 'diary-brief'() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.diaryBrief); },
  get intents() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.intents); },
  get 'scene-cast'() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.sceneCast); },
  get placeholder() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.placeholder); },
  get 'listed-actions'() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.listedActions); },
  get 'held-effects'() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.heldEffects); },
  get skills() { return i18n.t(($) => $.game.requestAnatomyLib.contextHints.skills); },
};
