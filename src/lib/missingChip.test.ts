import { describe, expect, it } from 'vitest';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';
import { shippedChipEdit, promptIsOff } from './missingChip';
import { PROMPT_TEXT_KEYS } from './promptPresets';
import { PROMPT_LABELS } from './promptGroups';
import { templateChipKeys } from './promptTemplate';
import { REPLY_FORMAT_CHIP } from './promptVariables';
import { buildStyledValues } from './sectionStyle';
import { TURN_PASSES } from './turnPipeline/turnPasses';
import type { TurnPassId, TurnPrompts } from './turnPipeline/turnPlan';
import { RAIN_WEATHER, testInput } from './turnPipeline/turnTestInputs';

const CHIP = REPLY_FORMAT_CHIP;
const SHIPPED = buildStyledValues(PROMPT_TEXT_DEFAULTS, 'markdown');
const WITH_CHIP = PROMPT_TEXT_KEYS.filter((key) => templateChipKeys(SHIPPED[key]).has(CHIP));

/** `text` after the edit, or null when there is none. */
const added = (text: string, shipped: string, chip = CHIP) => {
  const edit = shippedChipEdit(text, shipped, chip);
  return edit && text.slice(0, edit.start) + edit.insert + text.slice(edit.end);
};

describe('shippedChipEdit', () => {
  it.each(WITH_CHIP)('restores the built-in %s after its chip was deleted', (key) => {
    expect(added(SHIPPED[key].replace(CHIP, ''), SHIPPED[key])).toBe(SHIPPED[key]);
  });

  it('adds one separator to a text that has none', () => {
    expect(added('Pick the items.', `Built-in.\n\n${CHIP}`)).toBe(`Pick the items.\n\n${CHIP}`);
  });

  it('adds only the chip to an empty text', () => {
    expect(added('', `Built-in.\n\n${CHIP}`)).toBe(CHIP);
  });

  it('puts the chip before the first chip that follows it in the built-in text', () => {
    const shipped = `List:\n${CHIP}<NOTES|pre="\n\nNotes: "><PERSONA|markdown>`;
    expect(added('My list:\n<NOTES|pre="\n\nNotes: ">', shipped)).toBe(`My list:\n${CHIP}<NOTES|pre="\n\nNotes: ">`);
    expect(added('My list:\n\n<PERSONA|markdown>\nMy end.', shipped)).toBe(`My list:\n${CHIP}<PERSONA|markdown>\nMy end.`);
  });

  it('keeps the built-in blank space on both sides of the chip', () => {
    expect(added('Mine.\n<PERSONA|markdown>', `Built-in.\n\n${CHIP}\n\n<PERSONA|markdown>`)).toBe(`Mine.\n\n${CHIP}\n\n<PERSONA|markdown>`);
  });

  it('puts a chip with none after it beside the chip it follows, before text the author added', () => {
    const shipped = `Built-in.\n\n${CHIP}<NOTES><PERSONA|markdown>`;
    expect(added(`Mine.\n\n${CHIP}\n\nMy rule.`, shipped, '<NOTES>')).toBe(`Mine.\n\n${CHIP}<NOTES>\n\nMy rule.`);
    expect(added(`Mine.\n\n${CHIP}\n\nMy rule.`, shipped, '<PERSONA|markdown>')).toBe(`Mine.\n\n${CHIP}<PERSONA|markdown>\n\nMy rule.`);
  });

  it('goes to the end when built-in text stands between it and the chip before', () => {
    expect(added('<NOTES>\n\nMy rule.', `<NOTES>\n\nBuilt-in.\n\n${CHIP}`)).toBe(`<NOTES>\n\nMy rule.\n\n${CHIP}`);
  });

  it('keeps the affixes the built-in text gives the chip', () => {
    const shipped = 'Built-in.\n\n<NOTES|format=markdown|header="player notes">';
    expect(added('Mine.', shipped, '<NOTES>')).toBe('Mine.\n\n<NOTES|format=markdown|header="player notes">');
  });

  it('makes no edit when the text has the chip, or the built-in text has none', () => {
    expect(added(`${CHIP}\n\nMine.`, `Built-in.\n\n${CHIP}`)).toBeNull();
    expect(added('Mine.', 'Built-in.')).toBeNull();
  });
});

describe('promptIsOff', () => {
  // Each prompt that holds the chip, with its pass and its system prompt's field.
  const PASSES: Record<string, { pass: TurnPassId; field: keyof TurnPrompts }> = {
    statpick: { pass: 'statPick', field: 'statPick' },
    itempick: { pass: 'itemPick', field: 'itemPick' },
    inventory: { pass: 'inventory', field: 'inventory' },
    skilluses: { pass: 'skillUses', field: 'skillUses' },
    timepassed: { pass: 'timePassed', field: 'timePassed' },
    weather: { pass: 'weather', field: 'weather' },
    entitylocation: { pass: 'entityLocationAuto', field: 'entityLocation' },
  };
  it('covers each prompt that holds the chip', () => {
    expect(Object.keys(PASSES)).toHaveLength(WITH_CHIP.length);
  });

  const SETTINGS = { inventoryDue: true, skillUsesDue: true, itemPickDue: true, weatherDue: true, entityMovement: true };

  it.each(Object.entries(PASSES))('agrees with the turn on an empty %s prompt', (tab, { pass, field }) => {
    expect(PROMPT_LABELS).toHaveProperty(tab);
    const base = testInput({ weather: RAIN_WEATHER }, SETTINGS);
    const due = (text: string) => TURN_PASSES.find(({ id }) => id === pass)!.isDue({ ...base, prompts: { ...base.prompts, [field]: text } });
    expect(due('Text')).toBe(true);
    expect(promptIsOff(tab, (other) => (other === tab ? '' : 'Text'))).toBe(!due(''));
    expect(promptIsOff(tab, () => 'Text')).toBe(false);
  });
  it('reads Item Pick as off when Inventory Updates is off', () => {
    const base = testInput({}, SETTINGS);
    const itemPick = TURN_PASSES.find(({ id }) => id === 'itemPick')!;
    expect(itemPick.isDue({ ...base, prompts: { ...base.prompts, inventory: '' } })).toBe(false);
    expect(promptIsOff('itempick', (tab) => (tab === 'inventory' ? '' : 'Text'))).toBe(true);
  });
});
