/**
 * The Issues instrument's missing-source findings: one row per world copy whose source check failed, raised
 * from the answers the on-demand check collected rather than from the live pass, which reads no network.
 * The rules module owns the two rows this raises ({@link SOURCE_NOT_FOUND} and {@link SOURCE_UNAVAILABLE}),
 * so they group, sort, and dismiss exactly like a static finding.
 */
import { i18n } from '@/i18n/instance';
import { missingSources, type MissingSource, type SourceCopy, type SourceCheckResults } from '@/lib/sourceChecks';
import type { LibraryKind } from '@/lib/librarySources';
import {
  finding, SOURCE_NOT_FOUND, SOURCE_UNAVAILABLE,
  type Finding, type FindingItem, type FindingSection,
} from './rules';

/** The editor tab that lists a copy of this kind — the one reading, so a finding's item and its repair row
 *  can never send the author to different places. */
export const sourceSection = (kind: LibraryKind): FindingSection =>
  (kind === 'dictionary' ? 'dictionary' : 'entities');

/** The copy as a finding names it, on the editor tab that lists it. */
const asItem = (row: MissingSource): FindingItem => ({
  id: row.id,
  name: row.name,
  section: sourceSection(row.kind),
});

/** What one removed source costs the world: a required one stops a new game, an optional one nothing. */
const removedMessage = (row: MissingSource): string =>
  row.required
    ? i18n.t(($) => $.editor.bench.missingSources.requiredRemoved, { source: row.sourceName })
    : i18n.t(($) => $.editor.bench.missingSources.removed, { source: row.sourceName });

/**
 * One finding per copy whose source the check could not confirm.
 *
 * @param copies - The world's linked copies
 * @param results - What the check said about each source
 * @returns The findings, removed sources before unreachable ones
 */
export function checkMissingSources(
  copies: readonly SourceCopy[], results: SourceCheckResults,
): Finding[] {
  const rows = missingSources(copies, results);
  return [
    ...rows.filter((row) => row.status === 'not_found')
      .map((row) => finding(SOURCE_NOT_FOUND, removedMessage(row), [asItem(row)])),
    ...rows.filter((row) => row.status === 'unavailable')
      .map((row) => finding(
        SOURCE_UNAVAILABLE, i18n.t(($) => $.editor.bench.missingSources.unavailable, { source: row.sourceName }), [asItem(row)],
      )),
  ];
}

/** Whether a row in the Issues list is one of the two missing-source rows, which draw their own repairs. */
export function isSourceRule(ruleId: string): boolean {
  return ruleId === SOURCE_NOT_FOUND.id || ruleId === SOURCE_UNAVAILABLE.id;
}
