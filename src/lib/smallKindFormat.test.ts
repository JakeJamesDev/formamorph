import { describe, it, expect } from 'vitest';
import { NewerContentError, contentFormat, stampContent, type ContentKind } from './contentFormat';
import { SMALL_KIND_FORMATS, type SmallKind } from './smallKindFormat';
import { buildToolPack, parseToolPack } from './tools/toolPack';
import { buildSharedPreset, parseSharedContent } from './promptPresetShare';
import type { PromptValues } from './promptPresets';
import { buildHelpPresetFile, parseHelpPresetFile } from './formaquestion/helpPresetFile';
import { DEFAULT_HELP_PRESET_ID } from './formaquestion/helpPresets';
import { DEFAULT_HELP_SETTINGS } from './formaquestion/helpSettings';
import { buildMascotCardData, parseMascotCardData } from './formaquestion/mascotCard';
import { defaultMascotRig } from './formaquestion/mascot';
import { buildTemplatePack, parseTemplatePack } from '@/services/StatTemplateStorageService';

interface KindCase {
  kind: SmallKind;
  /** The field a released file marks and counts itself with, and the released values beside it. */
  counter: string;
  releasedMarks: Record<string, unknown>;
  releasedCounts: number[];
  write: () => object;
  /** Reads a file's data, throwing its refusal. */
  read: (data: object) => unknown;
}

const CASES: KindCase[] = [
  {
    kind: 'mascot', counter: 'version', releasedMarks: { formamorphKind: 'mascot' }, releasedCounts: [1],
    write: () => buildMascotCardData('Captain', defaultMascotRig(), (ref) => `data:image/png;base64,${btoa(JSON.stringify(ref))}`, '9.9.9'),
    read: (data) => parseMascotCardData(data),
  },
  {
    kind: 'prompt', counter: 'formatVersion', releasedMarks: { kind: 'formamorph-prompt-preset' }, releasedCounts: [1],
    write: () => buildSharedPreset({ name: 'Plain', style: 'markdown', values: { systemPrompt: 'Be terse.' } as PromptValues }, '9.9.9'),
    read: (data) => {
      const result = parseSharedContent(data, '9.9.9');
      if (!result.ok) throw new Error(result.error);
      return result.preset;
    },
  },
  {
    kind: 'toolPack', counter: 'formamorphTools', releasedMarks: {}, releasedCounts: [1],
    write: () => buildToolPack([], '9.9.9'),
    read: (data) => parseToolPack(JSON.stringify(data)),
  },
  {
    kind: 'helpPreset', counter: 'formamorphHelpPreset', releasedMarks: {}, releasedCounts: [1],
    write: () => buildHelpPresetFile(DEFAULT_HELP_SETTINGS, DEFAULT_HELP_PRESET_ID, '9.9.9')!,
    read: (data) => parseHelpPresetFile(JSON.stringify(data)),
  },
  {
    kind: 'statTemplatePack', counter: 'formamorphTemplates', releasedMarks: {}, releasedCounts: [1, 2],
    write: () => buildTemplatePack([{ id: 'a', kind: 'script', name: 'Drain', description: '', code: 'return 1;', timings: ['after'] }]),
    read: (data) => parseTemplatePack(JSON.stringify(data)),
  },
];

const NOUNS: Record<SmallKind, string> = {
  mascot: 'mascot card', prompt: 'prompt preset', toolPack: 'Tool pack', helpPreset: 'Formaquestion preset', statTemplatePack: 'template pack',
};

const OLD_FIELDS = ['kind', 'version', 'formatVersion', 'formamorphTools', 'formamorphHelpPreset', 'formamorphTemplates'];

/** `written` as a release wrote it: its old marker and count in place of the standard fields. */
function asReleased({ counter, releasedMarks, write }: KindCase, count: number): Record<string, unknown> {
  const { formamorphKind: _kind, format: _format, ...content } = write() as Record<string, unknown>;
  return { ...releasedMarks, [counter]: count, ...content };
}

describe.each(CASES)('the $kind file', (entry) => {
  const { kind, write, read, releasedCounts } = entry;

  it('writes the three standard fields and no old marker', () => {
    const file = write();
    expect(Object.keys(file).slice(0, 3)).toEqual(['formamorphKind', 'format', 'appVersion']);
    expect(file).toMatchObject({ formamorphKind: kind, format: SMALL_KIND_FORMATS[kind], appVersion: expect.any(String) });
    for (const field of OLD_FIELDS) expect(file).not.toHaveProperty(field);
    expect(() => read(file)).not.toThrow();
  });

  it.each(releasedCounts)('reads a released file counted %i as that format', (count) => {
    const released = asReleased(entry, count);
    expect(contentFormat(kind as ContentKind, released)).toBe(count);
    expect(() => read(released)).not.toThrow();
  });

  const refusal = `This ${NOUNS[kind]} requires a Formamorph update.`;

  it('refuses a higher format, whatever else the file holds', () => {
    const newer = { formamorphKind: kind, format: SMALL_KIND_FORMATS[kind] + 1, appVersion: '99.0.0' };
    expect(() => read({ ...write(), ...newer })).toThrow(refusal);
    expect(() => read(newer)).toThrow(refusal);
  });

  it('stamps the written format through stampContent', () => {
    expect(stampContent(kind as ContentKind, {})).toMatchObject({ formamorphKind: kind, format: SMALL_KIND_FORMATS[kind] });
  });
});

describe('a released count above this app', () => {
  it.each(CASES)('refuses the $kind file', (entry) => {
    expect(() => entry.read(asReleased(entry, SMALL_KIND_FORMATS[entry.kind] + 1))).toThrow(NOUNS[entry.kind]);
  });

  it('is a newer-content refusal', () => {
    expect(() => parseToolPack('{"formamorphTools":3,"tools":[]}')).toThrow(NewerContentError);
  });
});
