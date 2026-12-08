import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { typeClosure } from './typeClosure';

const FIXTURE: Record<string, string> = {
  'src/entry.ts': [
    "import type { Size } from './alias';",
    "import type { MODES } from './lib/modes';",
    'export interface Root { size: Size; mode: (typeof MODES)[number] }',
  ].join('\n'),
  'src/alias.ts': 'export type Size = number;',
  'src/lib/modes.ts': "export const MODES = ['fast', 'slow'] as const;",
  'src/unused.ts': 'export type Unused = string;',
};

describe('typeClosure', () => {
  let root = '';
  let before: ReturnType<typeof typeClosure>;
  const write = (file: string, text: string) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  const writeFixture = () => {
    for (const [file, text] of Object.entries(FIXTURE)) write(file, text);
  };
  const closure = () => typeClosure('src/entry.ts', 'Root', root);

  beforeAll(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'type-closure-'));
    writeFixture();
    before = closure();
  });
  afterEach(writeFixture);
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('lists the program files under src, sorted, the entry among them', () => {
    expect(before.files).toEqual(['src/alias.ts', 'src/entry.ts', 'src/lib/modes.ts']);
  });

  // Each edit changes text the closure inlines, so only the file list can name its file.
  it.each([
    ['a primitive alias in another file', 'src/alias.ts', 'export type Size = string;'],
    ['the lib const a typeof union reads', 'src/lib/modes.ts', "export const MODES = ['fast', 'slow', 'paused'] as const;"],
    ['the entry file', 'src/entry.ts', FIXTURE['src/entry.ts'].replace('size: Size;', 'size: Size; flag: boolean;')],
  ])('lists the file behind an edit to %s', (_, file, text) => {
    write(file, text);
    const after = closure();
    expect(after.closure).not.toBe(before.closure);
    expect(before.files).toContain(file);
    expect(after.files).toContain(file);
  });
});
