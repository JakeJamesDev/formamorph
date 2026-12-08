import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { manifestText, typeClosure } from '@/test/typeClosure';
import { WORLD_TYPE_DECISIONS } from './worldTypeDecisions';
import { WORLD_FORMAT, WORLD_FORMATS } from './worldFormat';

const { closure, files } = typeClosure('src/types/index.ts', 'World');
const hash = createHash('sha256').update(closure).digest('hex').slice(0, 16);

describe('the World type closure', () => {
  it('matches its snapshot', async () => {
    await expect(closure).toMatchFileSnapshot('./__snapshots__/world.types.txt');
  });

  it('lists its program files in its manifest', async () => {
    await expect(manifestText(files)).toMatchFileSnapshot('./__snapshots__/world.files.txt');
  });

  it('has a recorded decision for its current shape', () => {
    const newest = WORLD_TYPE_DECISIONS[WORLD_TYPE_DECISIONS.length - 1];
    expect(newest.hash, `The World type changed (closure hash ${hash}). Add an entry to src/lib/worldTypeDecisions.ts: "additive", or "format" with a new world format and its signals in src/lib/worldFormat.ts.`).toBe(hash);
  });

  it('names a format with signals for every format decision, and the newest is this app\'s', () => {
    const formats = WORLD_TYPE_DECISIONS.flatMap((d) => (d.decision === 'format' ? [d.format] : []));
    for (const format of formats) expect(WORLD_FORMATS.find((entry) => entry.format === format)?.signals.length).toBeGreaterThan(0);
    if (formats.length) expect(Math.max(...formats)).toBe(WORLD_FORMAT);
  });
});
