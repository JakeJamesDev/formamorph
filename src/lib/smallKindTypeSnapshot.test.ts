import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { manifestText, typeClosure } from '@/test/typeClosure';
import { SMALL_KIND_FORMATS, type SmallKind } from './smallKindFormat';
import { buildHelpPresetFile } from './formaquestion/helpPresetFile';
import { DEFAULT_HELP_PRESET_ID } from './formaquestion/helpPresets';
import { DEFAULT_HELP_SETTINGS } from './formaquestion/helpSettings';
import { SMALL_KIND_TYPE_DECISIONS } from './smallKindTypeDecisions';

/** Per kind: the module and name of the type its writer writes. */
const ROOTS: Readonly<Record<SmallKind, readonly [entry: string, type: string]>> = {
  mascot: ['src/lib/formaquestion/mascotCard.ts', 'MascotCardData'],
  prompt: ['src/lib/promptPresetShare.ts', 'SharedPreset'],
  toolPack: ['src/lib/tools/toolPack.ts', 'ToolPack'],
  helpPreset: ['src/lib/formaquestion/helpPresetFile.ts', 'HelpPresetFile'],
  statTemplatePack: ['src/services/StatTemplateStorageService.ts', 'StatTemplatePack'],
};

/** The format each kind stays at. A prompt preset writes a constant 3: the file of a preset whose author deleted a
 *  Locked Chip looks like a format 2 file, so no detector can tell them apart, and a stamp of 2 brings the chip back. */
const HELD_FORMATS: Readonly<Record<SmallKind, number>> = { mascot: 2, prompt: 3, toolPack: 2, helpPreset: 2, statTemplatePack: 2 };

/** Keys the type leaves open (`Record<string, …>`) that a released reader requires, as the writer writes them. */
const WRITTEN_KEYS: Partial<Record<SmallKind, () => string>> = {
  helpPreset: () => `written functions keys: ${Object.keys(buildHelpPresetFile(DEFAULT_HELP_SETTINGS, DEFAULT_HELP_PRESET_ID, '')!.functions).sort().join(', ')}\n`,
};

describe.each(Object.keys(ROOTS) as SmallKind[])('the %s type closure', (kind) => {
  const [entry, type] = ROOTS[kind];
  const { closure: typeText, files } = typeClosure(entry, type);
  const closure = typeText + (WRITTEN_KEYS[kind]?.() ?? '');
  const hash = createHash('sha256').update(closure).digest('hex').slice(0, 16);

  it('matches its snapshot', async () => {
    await expect(closure).toMatchFileSnapshot(`./__snapshots__/${kind}.types.txt`);
  });

  it('lists its program files in its manifest', async () => {
    await expect(manifestText(files)).toMatchFileSnapshot(`./__snapshots__/${kind}.files.txt`);
  });

  it('has a recorded decision for its current shape', () => {
    const decisions = SMALL_KIND_TYPE_DECISIONS[kind];
    const newest = decisions[decisions.length - 1];
    expect(newest.hash, `The ${type} type changed (closure hash ${hash}). Add an "additive" entry under ${kind} in src/lib/smallKindTypeDecisions.ts. A change that breaks a prior release's reader needs a new format, which the format guard below rules.`).toBe(hash);
  });

  it('stays at its held format', () => {
    const held = HELD_FORMATS[kind];
    expect(SMALL_KIND_FORMATS[kind], `A ${kind} format above ${held} needs a detector predicate with fixtures, and writers that stamp the detected lowest format, not a constant bump (spec Q24, Q68).`).toBe(held);
  });
});
