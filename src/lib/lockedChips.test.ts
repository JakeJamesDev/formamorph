import { describe, expect, it } from 'vitest';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { LOCKED_CHIP_MARK, placeLockedChips } from './lockedChips';
import {
  BUILTIN_PRESETS, DEFAULT_PRESET_ID, PROMPT_TEXT_KEYS, addDefaultPreset, addFullPreset, duplicatePreset, emptyStore, presetStoreCodec,
  putDownloadedPreset, setActive, updateValue, type PromptPresetStore, type PromptTextKey, type PromptValues,
} from './promptPresets';
import { buildSharedPreset, parseSharedJson, serializeSharedJson } from './promptPresetShare';
import { templateChipKeys } from './promptTemplate';
import { PROMPT_KIND_USER_VARIABLES, PROMPT_KIND_VARIABLES, type PromptKind, type PromptVariable } from './promptVariables';
import { buildStyledValues } from './sectionStyle';

const CHIP = '<REPLY FORMAT>';

/** The prompt text that holds the Reply Format chip in each of the seven prompts. */
const FIELDS = [
  'statPickPrompt', 'itemPickPrompt', 'inventoryUserPrompt', 'skillUsesUserPrompt', 'timePassedUserPrompt', 'weatherUserPrompt',
  'entityLocationUserPrompt',
] as const satisfies readonly PromptTextKey[];

const BUILTIN_VALUES = Object.fromEntries(
  BUILTIN_PRESETS.map(({ id, style }) => [id, buildStyledValues(PROMPT_TEXT_DEFAULTS, style)]),
) as Record<string, PromptValues>;

const chipCount = (text: string) => text.split(CHIP).length - 1;
const fieldsWithChip = (values: Partial<PromptValues>) => PROMPT_TEXT_KEYS.filter((key) => templateChipKeys(values[key] ?? '').has(CHIP));

/** What the next app start reads after `store` was saved. */
const reload = (store: PromptPresetStore) => presetStoreCodec.parse(presetStoreCodec.serialize(store));
/** `store` as an app from before the Locked Chips saved it. */
const storedWithoutMark = (store: PromptPresetStore) => JSON.stringify(store);

describe('placing the Locked Chips', () => {
  it.each(BUILTIN_PRESETS.map(({ id }) => id))('puts one Reply Format at the end of the seven prompts of the built-in %s preset', (id) => {
    const values = BUILTIN_VALUES[id];
    expect(fieldsWithChip(values).sort()).toEqual([...FIELDS].sort());
    for (const field of FIELDS) {
      expect(chipCount(values[field])).toBe(1);
      expect(values[field].endsWith(field === 'statPickPrompt' ? `\n${CHIP}` : `\n\n${CHIP}`)).toBe(true);
    }
  });

  it('is offered in those seven texts only, since a chip with no value goes out as its raw tag', () => {
    const offering = (kinds: Partial<Record<PromptKind, PromptVariable[]>>) =>
      Object.entries(kinds).filter(([, offered]) => offered.some(({ token }) => token === CHIP)).map(([kind]) => kind).sort();
    expect(offering(PROMPT_KIND_VARIABLES)).toEqual(['itempick', 'statpick']);
    expect(offering(PROMPT_KIND_USER_VARIABLES)).toEqual(['entitylocation', 'inventory', 'skilluses', 'timepassed', 'weather']);
  });

  it('leaves a prompt that already holds the chip, wherever it sits', () => {
    const moved = { inventoryUserPrompt: `${CHIP}\n\n<NARRATION>`, weatherUserPrompt: `Look up.\n${CHIP}\nBe brief.` };
    expect(placeLockedChips(moved)).toEqual(moved);
  });

  it('adds no field the preset lacks', () => {
    expect(placeLockedChips({ systemPrompt: 'Narrate.' })).toEqual({ systemPrompt: 'Narrate.' });
  });

  it('places the chip in an empty pick prompt, and keeps a prompt that is off because it is empty off', () => {
    const placed = placeLockedChips({ statPickPrompt: '', itemPickPrompt: '', inventoryPrompt: '', skillUsesPrompt: '' });
    expect(placed.statPickPrompt).toContain(CHIP);
    expect(placed.itemPickPrompt).toContain(CHIP);
    expect(placed).toMatchObject({ inventoryPrompt: '', skillUsesPrompt: '' });
  });

  it('runs only the steps above the mark', () => {
    expect(placeLockedChips({ weatherUserPrompt: '<NARRATION>' }, LOCKED_CHIP_MARK)).toEqual({ weatherUserPrompt: '<NARRATION>' });
  });
});

describe('a stored preset list', () => {
  const custom = { ...PROMPT_TEXT_DEFAULTS, weatherUserPrompt: 'Look up. <NARRATION>' };

  it('gets the chips once when it has no mark, and keeps the author’s text', () => {
    const old = storedWithoutMark(addFullPreset(emptyStore, 'p1', { name: 'Mine', values: custom, style: 'markdown' }));
    const first = presetStoreCodec.parse(old);
    expect(first.presets[0].values.weatherUserPrompt).toBe(`Look up. <NARRATION>\n\n${CHIP}`);
    expect(fieldsWithChip(first.presets[0].values).sort()).toEqual([...FIELDS].sort());
    expect(reload(first)).toEqual(first);
  });

  it('opens a preset whose prompts are not an object without placing', () => {
    const raw = JSON.stringify({ activeId: 'p1', presets: [{ id: 'p1', name: 'Broken', style: 'markdown', values: 'none' }] });
    expect(presetStoreCodec.parse(raw).presets[0].values).toBe('none');
  });
});

describe('a deleted chip stays deleted after a reload', () => {
  const imported = () => {
    const file = serializeSharedJson(buildSharedPreset({ name: 'Shared', style: 'markdown', values: BUILTIN_VALUES[DEFAULT_PRESET_ID] }, '1.0.0'));
    return parseSharedJson(file, '1.0.0').preset!;
  };

  const origins: [origin: string, store: () => PromptPresetStore][] = [
    ['a duplicated built-in preset', () => duplicatePreset(emptyStore, 'p1', 'Copy', BUILTIN_VALUES, {})],
    ['a duplicate of a user preset', () => duplicatePreset(duplicatePreset(emptyStore, 'p0', 'First', BUILTIN_VALUES, {}), 'p1', 'Copy', BUILTIN_VALUES, {})],
    ['a new preset', () => addDefaultPreset(emptyStore, 'p1', 'New', BUILTIN_VALUES, {})],
    ['an imported preset', () => addFullPreset(emptyStore, 'p1', { ...imported(), name: 'Imported' })],
    ['a downloaded preset', () => setActive(putDownloadedPreset(emptyStore, 'p1', { ...imported(), name: 'Downloaded', sourceId: 'listing' }), 'p1')],
  ];

  it.each(origins)('%s', (_origin, build) => {
    for (const field of FIELDS) {
      const before = build();
      const text = before.presets.find(({ id }) => id === 'p1')!.values[field];
      expect(chipCount(text)).toBe(1);
      const after = reload(reload(updateValue(before, field, text.replace(CHIP, '').trimEnd())));
      const values = after.presets.find(({ id }) => id === 'p1')!.values;
      expect(fieldsWithChip(values).sort()).toEqual(FIELDS.filter((f) => f !== field).sort());
    }
  });
});

describe('an imported preset', () => {
  const old = { statPickPrompt: 'Pick.', weatherUserPrompt: '<NARRATION>', inventoryPrompt: '' };
  /** A preset file as the app of `format` wrote it: a format 1 file counts in its old field. */
  const file = (format: number, values: Partial<PromptValues>) => JSON.stringify({
    ...(format === 1 ? { kind: 'formamorph-prompt-preset', formatVersion: 1 } : { formamorphKind: 'prompt', format }),
    appVersion: '1.0.0', name: 'Old', style: 'markdown', values,
  });

  it.each([1, 2])('of format %i holds each chip once, and an empty prompt stays empty', (format) => {
    const { preset } = parseSharedJson(file(format, old), '1.0.0');
    expect(preset!.values).toEqual({ statPickPrompt: `Pick.\n${CHIP}`, weatherUserPrompt: `<NARRATION>\n\n${CHIP}`, inventoryPrompt: '' });
  });

  it('of format 3 is not changed', () => {
    expect(parseSharedJson(file(3, old), '1.0.0').preset!.values).toEqual(old);
  });
});
