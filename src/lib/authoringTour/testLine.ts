/**
 * The Dictionary steps' test line: a player message In Game scans for the tour entry's keywords. The scan is
 * the Activation Tester's own, so an entry fires here exactly when it would fire during the game.
 */
import { i18n } from '@/i18n/instance';
import { parseKeywords } from '@/lib/dictionaryUtils';
import { buildTriggerReport, describeNearMiss, type NearMiss } from '@/lib/testBench/triggers';
import { tourEntity, tourEntry, type TourItems, type TourWorld } from './steps';

/** A player action that names the entry's first keyword, and the tour entity when it has a name. Empty with no keyword. */
export function sampleTestLine(world: TourWorld, items: TourItems): string {
  const entry = tourEntry(world, items);
  const keyword = entry ? parseKeywords(entry)[0]?.trim() : undefined;
  if (!keyword) return '';
  const who = tourEntity(world, items)?.name.trim();
  return who
    ? i18n.t(($) => $.help.inGame.sampleHitNamed, { who, keyword })
    : i18n.t(($) => $.help.inGame.sampleHit, { keyword });
}

/** A player action with none of the entry's keywords, the counterpart of `sampleTestLine`. */
export function sampleMissLine(world: TourWorld, items: TourItems): string {
  const who = tourEntity(world, items)?.name.trim();
  return who ? i18n.t(($) => $.help.inGame.sampleMissNamed, { who }) : i18n.t(($) => $.help.inGame.sampleMiss);
}

/** What the scan made of the tour entry for one test line, and how the pane shows it. */
export interface TestLineScan {
  /** The entry's trigger keywords, as the scan parses them. */
  keywords: string[];
  /** The keywords the line matched under the entry's rules. */
  hitKeywords: string[];
  /** The line split into runs, each marked when a keyword of the entry matched there. */
  segments: { text: string; hit: boolean }[];
  fired: boolean;
  /** The Activation Tester's sentence when a rule of the entry stopped it, in place of a plain miss. */
  reason?: string;
}

/** What the scan made of the tour entry for one test line. */
export type TestLineRead =
  /** The entry fired, and `text` is the dictionary block that holds it. */
  | { fired: true; text: string; rendered: boolean; scan: TestLineScan }
  /** The entry did not fire. */
  | { fired: false; scan: TestLineScan };

/** Near misses that mean the line has no keyword of the entry, which the pane says in its own words. */
const NO_KEYWORD: ReadonlySet<NearMiss | undefined> = new Set(['no-match', 'no-keywords']);

/** Scans `testLine` the way the Activation Tester does, with every chip read through `pins`. */
export function readTestLine(
  world: TourWorld, items: TourItems, testLine: string, pins: Record<string, string>,
): TestLineRead {
  const entry = tourEntry(world, items);
  const report = buildTriggerReport(world, testLine, { pins });
  const row = report.entries.find((e) => e.entryId === entry?.id);
  const scan: TestLineScan = {
    keywords: entry ? parseKeywords(entry) : [],
    hitKeywords: [...new Set((row?.hits ?? []).map((h) => h.keyword))],
    segments: report.segments.map((s) => ({
      text: s.text, hit: s.marks.some((m) => m.kind === 'entry' && m.id === entry?.id),
    })),
    fired: !!row?.fired,
    ...(row && !row.fired && !NO_KEYWORD.has(row.nearMiss) ? { reason: describeNearMiss(row) } : {}),
  };
  if (!entry || !row?.fired) return { fired: false, scan };
  // eslint-disable-next-line i18next/no-literal-string -- entry position id
  const position = entry.position === 'before' ? 'before' : 'after';
  const text = report.rendered.find((b) => b.position === position)?.text ?? '';
  // The game's renderer drops an entry with no Value, so a firing can add nothing to the block.
  return { fired: true, text, rendered: !!entry.value, scan };
}
