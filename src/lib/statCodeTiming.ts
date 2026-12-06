/**
 * A stat's scripts as the readers see them, and which timings read the turn's start. Its own
 * module because the editor, the template library, the Test Bench and the help text all name a box, and none of
 * them should pull the turn runner — and the QuickJS engine behind it — in to do it.
 */

import type { EffectScriptTiming, ItemScriptTiming, Script } from '@/types';
import { i18n } from '@/i18n/instance';
import { filledScripts, SCRIPT_TIMING_LABEL, type ScriptHome } from './scripts';

/** The two timings a stat's Code tab shows a box for. */
export type StatCodeTiming = 'before' | 'after';

/** The timings the runner runs over a turn's stats: the two boxes, At Game Start before the opening, During
 *  AI Output, which runs one narration sentence at a time, When a Trait Switches, once per switch, and the item
 *  timings, once per Item Instance event, and Each Turn, once per Effect Copy. */
export type RunTiming = StatCodeTiming | 'start' | 'output' | 'switch' | ItemScriptTiming | EffectScriptTiming;

/** Whether a run reads the turn's starting state: no ask, no regen and every delta zero. */
export const readsTurnStart = (timing: RunTiming): boolean => timing !== 'after';

/** The clock an editor run reads at turn one: the opening turn's start for a timing that reads the turn start,
 *  as play gives it, and a one-hour turn for After the AI. */
export const turnOneClock = (timing: RunTiming) => (readsTurnStart(timing)
  ? { deltaHours: 0, elapsedHours: 0 }
  : { deltaHours: 1, elapsedHours: 1 });

/** Both boxes in the order the turn runs them. */
// eslint-disable-next-line no-restricted-syntax -- script timing ids
export const STAT_CODE_TIMINGS = ['before', 'after'] as const satisfies readonly StatCodeTiming[];

/** What each box is called wherever an author reads it: the editor caption, the template menu, the help,
 *  the Test Bench findings. */
export const TIMING_LABEL = SCRIPT_TIMING_LABEL;

/** A box's name where its stat is named beside it, as in a Find All Uses row. */
export const TIMING_SHORT: Readonly<Record<Script['timing'], string>> = {
  get before() { return i18n.t(($) => $.game.scripts.timingShort.before); },
  get after() { return i18n.t(($) => $.game.scripts.timingShort.after); },
  get output() { return i18n.t(($) => $.game.scripts.timingShort.output); },
  get start() { return i18n.t(($) => $.game.scripts.timingShort.start); },
  get switch() { return i18n.t(($) => $.game.scripts.timingShort.switch); },
  get gained() { return i18n.t(($) => $.game.scripts.timingShort.gained); },
  get lost() { return i18n.t(($) => $.game.scripts.timingShort.lost); },
  get equipped() { return i18n.t(($) => $.game.scripts.timingShort.equipped); },
  get unequipped() { return i18n.t(($) => $.game.scripts.timingShort.unequipped); },
  get used() { return i18n.t(($) => $.game.scripts.timingShort.used); },
  get eachTurn() { return i18n.t(($) => $.game.scripts.timingShort.eachTurn); },
};

/** The confirm before a template replaces a box's code. */
export const replaceCodeTitle = (): string => i18n.t(($) => $.game.scripts.replaceCodeTitle);
export const replaceCodeDescription = (): string => i18n.t(($) => $.game.scripts.replaceCodeDescription);

/** A stat as far as its scripts go. Everything that reads code takes this much and no more. */
export type CodedStat = ScriptHome;

/** Whether a stat holds no script with code. */
export const noBoxes = (stat: CodedStat): boolean => filledScripts(stat).length === 0;

/** One script that holds code, for a reader that visits every script and says which it reports on. */
export type CodeBox = Script;

/** The scripts a stat fills, in stored order. A blank script is left out rather than reported on. */
export const filledCodeBoxes = (stat: CodedStat): CodeBox[] => filledScripts(stat);