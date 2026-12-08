import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { manifestText, typeClosure } from '@/test/typeClosure';
import { DICTIONARY_TYPE_DECISIONS, ENTITY_TYPE_DECISIONS, type ComponentTypeDecision } from './componentTypeDecisions';
import { DICTIONARY_FORMATS, ENTITY_FORMATS, type ComponentFormats } from './componentFormat';

const KINDS: Array<[string, readonly ComponentTypeDecision[], ComponentFormats, string]> = [
  ['Entity', ENTITY_TYPE_DECISIONS, ENTITY_FORMATS, 'ENTITY_TYPE_DECISIONS'],
  ['Dictionary', DICTIONARY_TYPE_DECISIONS, DICTIONARY_FORMATS, 'DICTIONARY_TYPE_DECISIONS'],
];

describe.each(KINDS)('the %s type closure', (type, decisions, table, list) => {
  const { closure, files } = typeClosure('src/types/index.ts', type);
  const hash = createHash('sha256').update(closure).digest('hex').slice(0, 16);

  it('matches its snapshot', async () => {
    await expect(closure).toMatchFileSnapshot(`./__snapshots__/${type.toLowerCase()}.types.txt`);
  });

  it('lists its program files in its manifest', async () => {
    await expect(manifestText(files)).toMatchFileSnapshot(`./__snapshots__/${type.toLowerCase()}.files.txt`);
  });

  it('has a recorded decision for its current shape', () => {
    const newest = decisions[decisions.length - 1];
    expect(newest.hash, `The ${type} type changed (closure hash ${hash}). Add an entry to ${list} in src/lib/componentTypeDecisions.ts: "additive", or "format" with a new format and its signals in src/lib/componentFormat.ts.`).toBe(hash);
  });

  it('names a format with signals for every format decision, and the newest is this app\'s', () => {
    const formats = decisions.flatMap((d) => (d.decision === 'format' ? [d.format] : []));
    for (const format of formats) expect(table.formats.find((entry) => entry.format === format)?.signals.length).toBeGreaterThan(0);
    if (formats.length) expect(Math.max(...formats)).toBe(table.formats[table.formats.length - 1].format);
  });
});
