/**
 * The Issues instrument's on-demand half: actually running every script in the real sandbox, every timing, and
 * reporting what came back. On demand rather than live because each script costs a QuickJS VM, and the badge
 * has to answer instantly on every keystroke.
 *
 * Pure with respect to the world: it takes the turn-one state Test Code takes, runs each script over a fresh Sandbox
 * Snapshot of what the scripts above it left, and returns findings. The rules module owns the rows this raises ({@link SCRIPT_EXECUTION},
 * {@link SCRIPT_UNKNOWN_NAME}), so an execution failure lists, groups and sorts exactly like a static finding.
 */
import type { StatCodeFailure, StatCodeResult } from '@/lib/statCodeExecutor';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { SAMPLE_SENTENCE } from '@/lib/scriptTestSamples';
import { askedBy, type ScriptPromptHost } from '@/lib/scriptPrompts';
import {
  ruleScripts, scriptFinding, scriptTreeWorldOf, SCRIPT_EXECUTION, SCRIPT_UNKNOWN_NAME, type Finding, type FindingItem, type RuleWorld,
} from './rules';
import { boxHomeOf } from '@/lib/codeBoxOwner';
import { openingHomeOf, type OpeningPersona } from '@/lib/openingState';
import { snapshotOf, type SandboxSnapshot, type UnitHome } from '@/lib/sandboxSnapshot';
import type { OpeningKey } from '@/lib/drawnOpening';
import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import { SCRIPT_TIMINGS } from '@/lib/scripts';
import type { RunTiming } from '@/lib/statCodeTiming';
import { afterScript, chainSnapshotOf, checkWalkOf, playedScripts } from '@/lib/statCodeTurn';
import { turnOneTurn } from '@/lib/turnPipeline/turnOneRead';
import { runRowPlace } from '@/lib/worldScripts';
import type { Script } from '@/types';

export { SCRIPT_EXECUTION, SCRIPT_UNKNOWN_NAME } from './rules';

/** What a failed run leaves behind: a During AI Output sentence passes unchanged (Q22); a stat script keeps a
 *  value; a trait or world script, which sets no value, changes nothing. */
type LeftBehind = 'output' | 'stat' | 'other';

/** How a run failed and what that leaves behind, in the author's words. */
function failureText(ref: string, kind: StatCodeFailure, left: LeftBehind): string {
  switch (kind) {
    case 'timeout':
      if (left === 'output') return i18n.t(($) => $.editor.bench.scriptCheck.failure.timeout.output, { ref });
      if (left === 'stat') return i18n.t(($) => $.editor.bench.scriptCheck.failure.timeout.stat, { ref });
      return i18n.t(($) => $.editor.bench.scriptCheck.failure.timeout.other, { ref });
    case 'non-number':
      if (left === 'output') return i18n.t(($) => $.editor.bench.scriptCheck.failure.nonNumber.output, { ref });
      if (left === 'stat') return i18n.t(($) => $.editor.bench.scriptCheck.failure.nonNumber.stat, { ref });
      return i18n.t(($) => $.editor.bench.scriptCheck.failure.nonNumber.other, { ref });
    case 'throw':
      if (left === 'output') return i18n.t(($) => $.editor.bench.scriptCheck.failure.throw.output, { ref });
      if (left === 'stat') return i18n.t(($) => $.editor.bench.scriptCheck.failure.throw.stat, { ref });
      return i18n.t(($) => $.editor.bench.scriptCheck.failure.throw.other, { ref });
    case 'bad-write':
      if (left === 'output') return i18n.t(($) => $.editor.bench.scriptCheck.failure.badWrite.output, { ref });
      return i18n.t(($) => $.editor.bench.scriptCheck.failure.badWrite.other, { ref });
    case 'canceled':
      if (left === 'output') return i18n.t(($) => $.editor.bench.scriptCheck.failure.canceled.output, { ref });
      return i18n.t(($) => $.editor.bench.scriptCheck.failure.canceled.other, { ref });
  }
}

/** One script the check runs, named as its row names it. */
type ScriptUnit = {
  /** Its row in the Scripts tab. */
  key: string;
  script: Script;
  /** Where the script lives, its stats at their opening values. */
  home: UnitHome;
  /** The script by its name or its owner-and-timing fallback, then its owner (Q22, Q49). */
  ref: string;
  /** The script's display name, shown beside its prompts (Q9). */
  label: string;
  item: FindingItem;
};

const leftBehind = ({ script, home }: ScriptUnit): LeftBehind =>
  (script.timing === 'output' ? 'output' : 'stat' in home ? 'stat' : 'other');

const quoteAll = (names: readonly string[]) =>
  formatList(names.map((text) => i18n.t(($) => $.editor.bench.quoted, { text })), 'unit');

/** The writes a run made to names the world lacks, as the row's first sentence; null when every write applied. */
function unknownNames(ref: string, { unknownPlaceholders = [], unknownTraits = [] }: StatCodeResult): string | null {
  const placeholders = quoteAll(unknownPlaceholders);
  const traits = quoteAll(unknownTraits);
  if (unknownPlaceholders.length && unknownTraits.length) {
    return i18n.t(($) => $.editor.bench.scriptCheck.unknown.placeholdersAndTraits, { ref, placeholders, traits });
  }
  if (unknownPlaceholders.length) return i18n.t(($) => $.editor.bench.scriptCheck.unknown.placeholders, { ref, placeholders });
  if (unknownTraits.length) return i18n.t(($) => $.editor.bench.scriptCheck.unknown.traits, { ref, traits });
  return null;
}

/** The diary writes an open-cast run could not place, as a sentence of the row; null when there are none (Q2).
 *  `ref` names the script when the sentence leads the row; without it, the sentence adds to the one before. */
const diaryNames = ({ maybeDiary = [] }: StatCodeResult, ref?: string): string | null => {
  if (!maybeDiary.length) return null;
  const names = quoteAll(maybeDiary);
  if (maybeDiary.length === 1) {
    return ref === undefined
      ? i18n.t(($) => $.editor.bench.scriptCheck.diary.alsoOne, { names })
      : i18n.t(($) => $.editor.bench.scriptCheck.diary.one, { ref, names });
  }
  return ref === undefined
    ? i18n.t(($) => $.editor.bench.scriptCheck.diary.alsoMany, { names })
    : i18n.t(($) => $.editor.bench.scriptCheck.diary.many, { ref, names });
};

/** The memory names an empty-list run found no memory under, as a sentence of the row; null when there are none
 *  (Q25). `ref` as for {@link diaryNames}. */
const memoryNames = ({ unknownMemories = [] }: StatCodeResult, ref?: string): string | null => {
  if (!unknownMemories.length) return null;
  const names = quoteAll(unknownMemories);
  if (unknownMemories.length === 1) {
    return ref === undefined
      ? i18n.t(($) => $.editor.bench.scriptCheck.memory.alsoOne, { names })
      : i18n.t(($) => $.editor.bench.scriptCheck.memory.one, { ref, names });
  }
  return ref === undefined
    ? i18n.t(($) => $.editor.bench.scriptCheck.memory.alsoMany, { names })
    : i18n.t(($) => $.editor.bench.scriptCheck.memory.many, { ref, names });
};

/** Every filled script in the world, in check order: the world's, then each stat's, then each trait's. A linked
 *  stat runs only scripts its link overrides; a Blueprint box runs once, under the Owner its home derives (Q11). */
const scriptUnits = (world: RuleWorld): ScriptUnit[] => {
  const placeholders = allPlaceholders(world);
  return ruleScripts(world).map(({ listed, ref, label, item }): ScriptUnit => ({
    key: listed.key,
    script: listed.box,
    home: listed.kind === 'world' ? { kind: 'world' } : openingHomeOf(boxHomeOf(listed.box, placeholders)),
    ref, label, item,
  }));
};

/** How many scripts a check runs. */
export const checkedScriptCount = (world: RuleWorld): number => scriptUnits(world).length;

/** What a Bench run reads beyond the world: the lens persona and the picked Opening, None when absent. */
export interface BenchRun {
  persona?: OpeningPersona;
  opening?: OpeningKey | null;
}

/** The Bench's snapshot of `world` at turn one for a `timing` run: the Script Landing's assembly over the turn-one
 *  read, and the open cast, with no editor overlays (Q2, Q6; Script Landing Q11). */
export const benchSnapshotOf = (world: RuleWorld, timing: RunTiming, run: BenchRun = {}): SandboxSnapshot =>
  snapshotOf(turnOneTurn(world, timing, run).state, { openCast: true });

/** What a run of `unit` reports, or null when it ran clean and every write named something. */
function findingOf(unit: ScriptUnit, result: StatCodeResult): Finding | null {
  const { ref, item } = unit;
  if (result.error) return scriptFinding(SCRIPT_EXECUTION, failureText(ref, result.kind ?? 'throw', leftBehind(unit)), item);
  const unknown = unknownNames(ref, result);
  if (unknown) {
    const also = [diaryNames(result), memoryNames(result)].filter((part) => part !== null);
    const message = also.reduce((text, next) => i18n.t(($) => $.editor.bench.scriptCheck.thenAlso, { text, next }), unknown);
    return scriptFinding(SCRIPT_UNKNOWN_NAME, message, item);
  }
  const diary = diaryNames(result, ref);
  const named = memoryNames(result, diary === null ? ref : undefined);
  const maybes = [diary, named].filter((part) => part !== null);
  if (maybes.length) return scriptFinding(SCRIPT_UNKNOWN_NAME, maybes.join(' '), item);
  return null;
}

/** A Blueprint box runs once under its own Owner, not under the first owner a play run reaches it through. */
const isBlueprintHome = ({ kind }: UnitHome) => kind === 'blueprintStat' || kind === 'blueprintTrait';

/**
 * Run each filled script once, in its own timing, and report the ones that fail, then the ones whose writes
 * named nothing. Each timing walks the Scripts tab's order from the world at turn one, every script reading the writes
 * of the scripts above it. A script play wouldn't run now, such as one on an off trait, still runs and reports but
 * adds nothing (Q26). A blank script never reaches the sandbox, so a world of plain stats costs nothing. A During AI
 * Output script rewrites a sample sentence and a switch script fires on a sample trait (Q49). `prompts` answers
 * `player.*`.
 */
export async function checkScripts(
  world: RuleWorld, { prompts, ...run }: BenchRun & { prompts?: ScriptPromptHost } = {},
): Promise<Finding[]> {
  const units = scriptUnits(world);
  if (!units.length) return [];
  const treeWorld = scriptTreeWorldOf(world);
  const found = new Map<ScriptUnit, Finding | null>();
  for (const timing of SCRIPT_TIMINGS) {
    const placeOf = runRowPlace(treeWorld, timing);
    const rows = units.filter((unit) => unit.script.timing === timing).sort((a, b) => placeOf(a.key) - placeOf(b.key));
    if (!rows.length) continue;
    let walk = checkWalkOf(turnOneTurn(world, timing, run));
    let sentence = SAMPLE_SENTENCE;
    let choices: readonly string[] | undefined;
    for (const unit of rows) {
      const played = playedScripts(walk.turn).get(unit.key);
      const result = await chainSnapshotOf(walk.turn, { openCast: true }).run({
        // A script in play reads its own stat as the chain left it.
        home: played && !isBlueprintHome(unit.home) ? played.unit.home : unit.home, timing, code: unit.script.code,
        ...(prompts && { prompts: askedBy(prompts, unit.label) }),
        ...(timing === 'output' && { narration: sentence }),
        ...(timing === 'switch' && { switched: 'sample' as const }),
        ...(choices && { choices }),
      });
      found.set(unit, findingOf(unit, result));
      if (!played || result.error) continue;
      walk = afterScript(walk, played, result);
      sentence = result.sentence ?? sentence;
      choices = result.choices ?? choices;
    }
  }
  return units.flatMap((unit) => found.get(unit) ?? []);
}
