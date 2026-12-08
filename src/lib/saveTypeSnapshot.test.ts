import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { manifestText, typeClosure } from '@/test/typeClosure';
import { SAVE_TYPE_DECISIONS } from './saveTypeDecisions';
import { SAVE_FORMAT, SAVE_FORMATS } from './saveFormat';

const { closure, files } = typeClosure('src/types/index.ts', 'SaveObject');
const hash = createHash('sha256').update(closure).digest('hex').slice(0, 16);

describe('the SaveObject type closure', () => {
  it('matches its snapshot', async () => {
    await expect(closure).toMatchFileSnapshot('./__snapshots__/save.types.txt');
  });

  it('lists its program files in its manifest, the module whose const builds the show-size union among them', async () => {
    expect(files).toContain('src/lib/scriptPrompts.ts');
    await expect(manifestText(files)).toMatchFileSnapshot('./__snapshots__/save.files.txt');
  });

  it('has a recorded decision for its current shape', () => {
    const newest = SAVE_TYPE_DECISIONS[SAVE_TYPE_DECISIONS.length - 1];
    expect(newest.hash, `The SaveObject type changed (closure hash ${hash}). Add an entry to src/lib/saveTypeDecisions.ts: "additive", or "format" with a new save format and its signals in src/lib/saveFormat.ts.`).toBe(hash);
  });

  it('names a known format for every format decision, and the newest is this app\'s', () => {
    const formats = SAVE_TYPE_DECISIONS.flatMap((d) => (d.decision === 'format' ? [d.format] : []));
    for (const format of formats) expect(SAVE_FORMATS.some((entry) => entry.format === format)).toBe(true);
    if (formats.length) expect(Math.max(...formats)).toBe(SAVE_FORMAT);
  });
});
