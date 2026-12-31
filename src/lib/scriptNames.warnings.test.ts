import { describe, expect, it } from 'vitest';
import { allRows, homeOptions, NO_NAME_ROWS, readRow } from '@/test/scriptNameTable';
import { codeDiagnostics } from './statCodeAnalysis';

/** The shared table through warnings. */

/** What a misspelled name is marked with, by row. */
const MARKS: Record<string, 'error' | 'warning'> = {
  'stat dot': 'error', 'stat in a stat box': 'error', 'stat on owner': 'error', 'stat on an entity': 'warning',
  'trait dot': 'error', 'trait in a trait box': 'error', 'trait in a World Tool': 'error',
  'trait on persona': 'warning', 'trait on an entity': 'warning',
  'placeholder dot': 'error', 'placeholder on an entity': 'warning', 'placeholder on a book': 'warning',
  'entity dot': 'warning', 'entity in brackets': 'warning', 'dictionary dot': 'warning',
  'option dot': 'error', 'option in brackets': 'error',
  'compare the opening name': 'warning', 'case on the opening name': 'warning',
};

/** Rows that get no mark yet. Ticket 05 fills these. */
const NOT_YET = new Set([
  ...allRows().filter(({ kind, form }) => (form !== 'key' && kind !== 'opening') || kind === 'layer').map(({ row }) => row.id),
  'stat through a variable', 'trait on owner', 'trait through a variable', 'trait through a variable named as the global',
  'trait on owner in an own trait', 'trait on owner in a link override',
  'trait in backticks', 'trait with an escaped quote', 'placeholder on owner', 'placeholder on an item', 'entry dot',
  'location dot', 'location in brackets', 'item dot', 'item in brackets', 'item in an item script', 'currency in brackets',
  'effect in brackets', 'effect in an Effect script', 'skill in brackets', 'skill in a Skill script',
]);

describe('warnings', () => {
  it.each(allRows())('$row.id leaves a correct name unmarked', ({ row }) => {
    expect(codeDiagnostics(readRow(row).code, homeOptions(row.home))).toEqual([]);
  });

  it.each(allRows())('$row.id marks a misspelled name', ({ row }) => {
    const { code, from, to } = readRow(row);
    // Before the last letter, so the escaped quote row stays one literal.
    const typo = `${code.slice(0, to)}zz${code.slice(to)}`;
    const marks = codeDiagnostics(typo, homeOptions(row.home));
    expect(marks.map((mark) => mark.severity)).toEqual(NOT_YET.has(row.id) ? [] : [MARKS[row.id]]);
    for (const mark of marks) {
      expect(mark.from).toBeLessThanOrEqual(from + 1);
      expect(mark.to).toBeGreaterThanOrEqual(to);
    }
  });

  it.each(NO_NAME_ROWS)('$id is not marked', (row) => {
    expect(codeDiagnostics(readRow(row).code, homeOptions(row.home))).toEqual([]);
  });
});
