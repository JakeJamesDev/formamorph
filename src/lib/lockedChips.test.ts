import { describe, expect, it } from 'vitest';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { LOCKED_CHIP_MARK, placeLockedChips, runPlacementSteps } from './lockedChips';
import {
  BUILTIN_PRESETS, DEFAULT_PRESET_ID, PROMPT_TEXT_KEYS, activeValues, addDefaultPreset, addFullPreset, duplicatePreset, emptyStore, presetStoreCodec,
  putDownloadedPreset, setActive, updateValue, type PromptPresetStore, type PromptTextKey, type PromptValues,
} from './promptPresets';
import { buildSharedPreset, parseSharedJson, restampSharedPreset, serializeSharedJson } from './promptPresetShare';
import { templateChipKeys } from './promptTemplate';
import { PROMPT_KIND_USER_VARIABLES, PROMPT_KIND_VARIABLES, type PromptKind, type PromptVariable } from './promptVariables';
import { buildStyledValues } from './sectionStyle';
import { SHIPPED_PROMPT_DEFAULTS } from './worldPrompt';

const CHIP = '<REPLY FORMAT>';
const ITEMS = '<ITEM EFFECTS>';
const SKILLS = '<SKILL EFFECTS>';
const SLOTS = '<EQUIPMENT SLOTS>';

const SKILL_LIST = '<SKILLS>';
const PLAN = '<TURN PLAN>';
const LISTED = '<LISTED ACTIONS>';
const HELD = '<HELD EFFECTS>';

/** Each prompt text with a chip that the narration's messages also carry. */
const MESSAGES: readonly (readonly [field: PromptTextKey, chip: string])[] = [
  ['actionListPrompt', LISTED], ['effectsPrompt', HELD], ['skillsMessagePrompt', SKILL_LIST], ['directorUserPrompt', SKILL_LIST],
  ['skillUsesPrompt', SKILL_LIST], ['turnPlanPrompt', PLAN],
  ['thinkingUserPrompt', SKILL_LIST], ['characterUserPrompt', SKILL_LIST], ['storyboardUserPrompt', SKILL_LIST],
];

/** Each prompt text with note chips at its end, in order. */
const NOTES: readonly (readonly [field: PromptTextKey, chips: readonly string[]])[] = [
  ['statPickPrompt', [ITEMS, SKILLS]], ['statUpdatesPrompt', [ITEMS, SKILLS]], ['inventoryPrompt', [SLOTS]],
];

/** The prompt text that holds the Reply Format chip in each of the seven prompts. */
const FIELDS = [
  'statPickPrompt', 'itemPickPrompt', 'inventoryUserPrompt', 'skillUsesUserPrompt', 'timePassedUserPrompt', 'weatherUserPrompt',
  'entityLocationUserPrompt',
] as const satisfies readonly PromptTextKey[];

const BUILTIN_VALUES = Object.fromEntries(
  BUILTIN_PRESETS.map(({ id, style }) => [id, buildStyledValues(PROMPT_TEXT_DEFAULTS, style)]),
) as Record<string, PromptValues>;

const chipCount = (text: string) => text.split(CHIP).length - 1;
const fieldsWithChip = (values: Partial<PromptValues>, chip = CHIP) => PROMPT_TEXT_KEYS.filter((key) => templateChipKeys(values[key] ?? '').has(chip));
/** The tokens of `chip` in `text`, each with its note. */
const tokensOf = (text: string, chip: string): string[] => text.match(new RegExp(`${chip.slice(0, -1)}[^>]*>`, 'g')) ?? [];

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
      // Stat Pick's note chips follow its Reply Format.
      const own = values[field].split(ITEMS.slice(0, -1))[0];
      expect(own.endsWith(field === 'statPickPrompt' ? `\n${CHIP}` : `\n\n${CHIP}`)).toBe(true);
    }
  });

  it.each(BUILTIN_PRESETS.map(({ id }) => id))('ends the stat and inventory prompts of the built-in %s preset with their note chips, in order', (id) => {
    for (const [field, chips] of NOTES) {
      const tokens = chips.flatMap((chip) => tokensOf(BUILTIN_VALUES[id][field], chip));
      expect(tokens).toHaveLength(chips.length);
      expect(BUILTIN_VALUES[id][field].endsWith(tokens.join(''))).toBe(true);
    }
    expect([ITEMS, SKILLS, SLOTS].map((chip) => fieldsWithChip(BUILTIN_VALUES[id], chip).sort()))
      .toEqual([['statPickPrompt', 'statUpdatesPrompt'], ['statPickPrompt', 'statUpdatesPrompt'], ['inventoryPrompt']]);
  });

  it('places both effects chips in the shipped stat prompt that a world prompt is compared with', () => {
    expect([ITEMS, SKILLS].map((chip) => tokensOf(SHIPPED_PROMPT_DEFAULTS.statUpdates, chip).length)).toEqual([1, 1]);
  });

  it('is offered only in the texts whose request fills the chip, since a chip with no value goes out as its raw tag', () => {
    const offering = (kinds: Partial<Record<PromptKind, PromptVariable[]>>, chip = CHIP) =>
      Object.entries(kinds).filter(([, offered]) => offered.some(({ token }) => token === chip)).map(([kind]) => kind).sort();
    expect(offering(PROMPT_KIND_VARIABLES)).toEqual(['itempick', 'statpick']);
    expect(offering(PROMPT_KIND_USER_VARIABLES)).toEqual(['entitylocation', 'inventory', 'skilluses', 'timepassed', 'weather']);
    expect(offering(PROMPT_KIND_VARIABLES, ITEMS)).toEqual(['statpick', 'statupdates']);
    expect(offering(PROMPT_KIND_VARIABLES, SKILLS)).toEqual(['statpick', 'statupdates']);
    expect(offering(PROMPT_KIND_VARIABLES, SLOTS)).toEqual(['inventory']);
    for (const chip of [ITEMS, SKILLS, SLOTS]) expect(offering(PROMPT_KIND_USER_VARIABLES, chip)).toEqual([]);
    expect([SKILL_LIST, PLAN, LISTED, HELD].map((chip) => offering(PROMPT_KIND_VARIABLES, chip))).toEqual([['skilluses'], [], [], []]);
    expect([SKILL_LIST, PLAN, LISTED, HELD].map((chip) => offering(PROMPT_KIND_USER_VARIABLES, chip))).toEqual([['character', 'director', 'narration', 'storyboard', 'thinking'], ['narration'], [], []]);
  });

  it('leaves a prompt that already holds the chip, wherever it sits', () => {
    const moved = { inventoryUserPrompt: `${CHIP}\n\n<NARRATION>`, weatherUserPrompt: `Look up.\n${CHIP}\nBe brief.` };
    expect(placeLockedChips(moved)).toEqual(moved);
  });

  it('leaves a note chip the author reworded or left bare', () => {
    const own = { statUpdatesPrompt: '<SKILL EFFECTS>\nTrack.<ITEM EFFECTS|pre="\n\nSkip: ">', inventoryPrompt: 'Sort.\n<EQUIPMENT SLOTS|post=" fit.">' };
    expect(placeLockedChips(own)).toEqual(own);
  });

  it.each(BUILTIN_PRESETS.map(({ id }) => id))('puts one chip in each message of the built-in %s preset', (id) => {
    for (const [field, chip] of MESSAGES) expect([field, tokensOf(BUILTIN_VALUES[id][field], chip).length]).toEqual([field, 1]);
  });

  it('puts a list under the author’s line, and alone in a blank message', () => {
    expect(placeLockedChips({ actionListPrompt: 'Since then:', effectsPrompt: '' })).toEqual({ actionListPrompt: `Since then:\n${LISTED}`, effectsPrompt: HELD });
    expect(placeLockedChips({ actionListPrompt: ' \n', effectsPrompt: 'On you:' })).toEqual({ actionListPrompt: LISTED, effectsPrompt: `On you:\n${HELD}` });
  });

  it('adds no field the preset lacks', () => {
    expect(placeLockedChips({ systemPrompt: 'Narrate.' })).toEqual({ systemPrompt: 'Narrate.' });
  });

  it('places the chips in an empty pick or stat prompt, and keeps a prompt that is off because it is empty off', () => {
    const placed = placeLockedChips({ statPickPrompt: '', statUpdatesPrompt: '', itemPickPrompt: '', inventoryPrompt: '', skillUsesPrompt: '' });
    expect(placed.statPickPrompt).toContain(CHIP);
    expect(placed.itemPickPrompt).toContain(CHIP);
    // An empty Stat Updates prompt is still sent.
    for (const chip of [ITEMS, SKILLS]) expect(tokensOf(placed.statUpdatesPrompt, chip)).toHaveLength(1);
    expect(placed).toMatchObject({ inventoryPrompt: '', skillUsesPrompt: '' });
    // A prompt of spaces alone is still sent, so it keeps its note.
    expect(tokensOf(placeLockedChips({ inventoryPrompt: ' \n' }).inventoryPrompt, SLOTS)).toHaveLength(1);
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

  it.each(BUILTIN_PRESETS.map(({ id, style }) => [id, style] as const))('sends the shipped planning and Diary messages when a %s-style preset predates them', (_id, style) => {
    const planning = ['thinkingUserPrompt', 'characterUserPrompt', 'storyboardUserPrompt', 'diaryUserPrompt'] as const;
    const values = Object.fromEntries(Object.entries(custom).filter(([key]) => !planning.some((field) => field === key))) as PromptValues;
    const old = storedWithoutMark(addFullPreset(emptyStore, 'p1', { name: 'Mine', values, style }));
    const sent = activeValues(presetStoreCodec.parse(old), BUILTIN_VALUES);
    for (const field of planning) expect([field, sent[field]]).toEqual([field, PROMPT_TEXT_DEFAULTS[field]]);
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

  const placements = [...MESSAGES, ...FIELDS.map((field) => [field, CHIP] as const), ...NOTES.flatMap(([field, chips]) => chips.map((chip) => [field, chip] as const))];

  it.each(origins)('%s', (_origin, build) => {
    for (const [field, chip] of placements) {
      const before = build();
      const text = before.presets.find(({ id }) => id === 'p1')!.values[field];
      const tokens = tokensOf(text, chip);
      expect(tokens).toHaveLength(1);
      const after = reload(reload(updateValue(before, field, text.replace(tokens[0], '').trimEnd())));
      const values = after.presets.find(({ id }) => id === 'p1')!.values;
      const others = placements.filter(([f, c]) => c === chip && f !== field).map(([f]) => f);
      expect(fieldsWithChip(values, chip).sort()).toEqual(others.sort());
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
    const { statPickPrompt, ...rest } = preset!.values;
    expect(rest).toEqual({ weatherUserPrompt: `<NARRATION>\n\n${CHIP}`, inventoryPrompt: '' });
    const pick = statPickPrompt!;
    expect(pick.startsWith(`Pick.\n${CHIP}${ITEMS.slice(0, -1)}`)).toBe(true);
    expect([CHIP, ITEMS, SKILLS].map((chip) => tokensOf(pick, chip).length)).toEqual([1, 1, 1]);
  });

  it('of format 3 is not changed', () => {
    expect(parseSharedJson(file(3, old), '1.0.0').preset!.values).toEqual(old);
  });
});

describe('the options of a new prompt', () => {
  const options = {
    samplers: { inventory: { temperature: { custom: true, value: 0.4 } } },
    reasoning: { inventory: { enabled: true, level: 'high' } },
    reasoningBudget: { inventory: 120 },
    maxOutput: { inventory: { custom: true, value: 1024 } },
    promptEndpoints: { inventory: 'small' },
  };

  it('copies each option of Inventory Updates once, and keeps the ones Item Descriptions has', () => {
    const own = { ...options, samplers: { ...options.samplers, itemDescription: { temperature: { custom: true, value: 1.2 } } } };
    const placed = runPlacementSteps(own) as Record<string, Record<string, unknown>>;
    expect(placed.samplers).toEqual(own.samplers);
    for (const field of ['reasoning', 'reasoningBudget', 'maxOutput', 'promptEndpoints'] as const) {
      expect(placed[field]).toEqual({ ...options[field], itemDescription: options[field].inventory });
    }
    // The next start reads the saved mark, so an option the user cleared stays cleared.
    expect(runPlacementSteps(options, LOCKED_CHIP_MARK)).toEqual(options);
  });

  it('adds nothing when Inventory Updates has its defaults, and leaves a broken field alone', () => {
    const raw = { samplers: { summary: {} }, reasoning: 'high', maxOutput: null, values: 'none' };
    expect(runPlacementSteps(raw)).toEqual(raw);
  });

  it.each([[1, true], [2, true], [3, false]])('copies them in a file of format %i: %s', (format, copies) => {
    const { promptEndpoints: _routing, ...shared } = options;
    const file = JSON.stringify({
      ...(format === 1 ? { kind: 'formamorph-prompt-preset', formatVersion: 1 } : { formamorphKind: 'prompt', format }),
      appVersion: '1.0.0', name: 'Old', style: 'markdown', values: { weatherUserPrompt: '<NARRATION>' }, ...shared,
    });
    const preset = parseSharedJson(file, '1.0.0').preset!;
    expect(preset.maxOutput).toEqual({ ...shared.maxOutput, ...(copies && { itemDescription: shared.maxOutput.inventory }) });
    const restamped = restampSharedPreset(JSON.parse(file) as object);
    expect(restamped.reasoningBudget).toEqual({ inventory: 120, ...(copies && { itemDescription: 120 }) });
  });
});

it.each(BUILTIN_PRESETS.map(({ id }) => id))('gives the helper prompts the same text in the built-in %s preset', (id) => {
  for (const field of ['itemDescriptionPrompt', 'itemDescriptionUserPrompt', 'descriptionSummaryPrompt', 'playerDescriptionPrompt', 'aiDescriptionPrompt'] as const) {
    expect(BUILTIN_VALUES[id][field]).toBe(PROMPT_TEXT_DEFAULTS[field]);
  }
});
