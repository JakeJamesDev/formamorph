// The placement steps: they bring a stored or shared preset up to date with the Locked Chips and with a new prompt's options.
import type { AIRequestType } from '@/types';
import type { OptionField } from './presetFields';
import type { PromptTextKey, PromptValues } from './promptPresets';
import { isRecord } from './tools/toolValidation';
import { templateChipKeys } from './promptTemplate';
import {
  EQUIPMENT_SLOTS_CHIP, HELD_EFFECTS_CHIP, ITEM_EFFECTS_CHIP, LISTED_ACTIONS_CHIP, REPLY_FORMAT_CHIP, SKILL_EFFECTS_CHIP, SKILLS_CHIP,
  chipTokenKey, joinToken,
} from './promptVariables';
import { fixedEnglish } from './fixedEnglish';

/** One Locked Chip at the end of one prompt text, with the blank space that separates it from the text. */
interface ChipPlacement {
  field: PromptTextKey;
  gap: string;
  chip: string;
  /** Leaves an empty prompt empty, which keeps its request off. A prompt of spaces alone is still sent. */
  keepEmpty?: true;
  /** Puts the chip alone in a blank text, in place of the blank space. */
  aloneWhenBlank?: true;
}

/** A new prompt's options, copied from the prompt whose request it was part of. */
interface OptionsCopy {
  optionsFrom: AIRequestType;
  optionsTo: AIRequestType;
}

/** The options a copy takes: every one that both prompts have. */
const copiedOptions = ['samplers', 'reasoning', 'reasoningBudget', 'maxOutput', 'promptEndpoints'] as const satisfies readonly OptionField[];

// A note's blank line is part of its Prepend, so a chip with no data sends nothing at all.

/** Item Effects in its shipped note: the items whose effects the game applies, so the tracker leaves them out. */
export const ITEM_EFFECTS_NOTE = joinToken({
  base: ITEM_EFFECTS_CHIP,
  pre: fixedEnglish('\n\nThe game applies what these items do to stats when they are equipped, used or consumed: '),
  post: fixedEnglish('. The readings already hold those changes; record the other changes this turn made.'),
});

// skill-pass-probe.cli.ts is the evidence bar for any change to this wording.
const skillEffectsNote = (counted: string): string => joinToken({
  base: SKILL_EFFECTS_CHIP,
  pre: fixedEnglish(`\n\n## What the game counts itself
When one of these skills is used, the game changes the stats beside it on its own. That change is already counted, so ${counted}\n`),
});

/** Skill Effects in its shipped note, for a reply that gives every stat a number. */
export const SKILL_EFFECTS_NOTE = skillEffectsNote(
  fixedEnglish('it gets 0 here. Such a stat gets a number only when something else in the narration moved it.'),
);

/** Skill Effects in its shipped note, for a reply that leaves an unmoved stat out. */
export const SKILL_EFFECTS_MOVED_NOTE = skillEffectsNote(
  fixedEnglish('it stays off the list here. Such a stat goes on the list only when something else in the narration moved it.'),
);

/** Equipment Slots in its shipped note: the slots a new item can take, and what counts as a new item. */
const EQUIPMENT_SLOTS_NOTE = joinToken({
  base: EQUIPMENT_SLOTS_CHIP,
  pre: fixedEnglish("\n\nThe world's slots: "),
  post: fixedEnglish('.\nA new item is one that Items Here does not list. It arrives by a gain, or by a buy from its seller, and never by a transfer. An item Items Here marks hidden is already listed, so it has a reveal when it comes into view.'),
});

const replyFormat = (field: PromptTextKey, gap = '\n\n'): ChipPlacement => ({ field, gap, chip: REPLY_FORMAT_CHIP });

/** Item descriptions went out as Inventory requests, with Inventory's options. */
const itemDescriptionOptions: OptionsCopy = { optionsFrom: 'inventory', optionsTo: 'itemDescription' };

/** The placement steps in order. A released step never changes: a stored preset list counts the steps it has had. */
const STEPS: readonly (readonly (ChipPlacement | OptionsCopy)[])[] = [
  [
    // The Stat Pick's format continues the prompt's last list.
    replyFormat('statPickPrompt', '\n'),
    replyFormat('itemPickPrompt'),
    replyFormat('inventoryUserPrompt'),
    replyFormat('skillUsesUserPrompt'),
    replyFormat('timePassedUserPrompt'),
    replyFormat('weatherUserPrompt'),
    replyFormat('entityLocationUserPrompt'),
  ],
  [
    { field: 'statPickPrompt', gap: '', chip: ITEM_EFFECTS_NOTE },
    { field: 'statPickPrompt', gap: '', chip: SKILL_EFFECTS_MOVED_NOTE },
    { field: 'statUpdatesPrompt', gap: '', chip: ITEM_EFFECTS_NOTE },
    { field: 'statUpdatesPrompt', gap: '', chip: SKILL_EFFECTS_NOTE },
    { field: 'inventoryPrompt', gap: '', chip: EQUIPMENT_SLOTS_NOTE, keepEmpty: true },
  ],
  [
    { field: 'actionListPrompt', gap: '\n', chip: LISTED_ACTIONS_CHIP, aloneWhenBlank: true },
    { field: 'effectsPrompt', gap: '\n', chip: HELD_EFFECTS_CHIP, aloneWhenBlank: true },
    { field: 'directorUserPrompt', gap: '', chip: joinToken({ base: SKILLS_CHIP, pre: '\n\n' }) },
    { field: 'skillUsesPrompt', gap: '\n\n', chip: SKILLS_CHIP, keepEmpty: true },
  ],
  [itemDescriptionOptions],
];

/** The number of placement steps, which every save writes as the stored preset list's mark. */
export const LOCKED_CHIP_MARK = STEPS.length;

/**
 * `values` with the chips of every step above `mark`, each at the end of its text.
 * Runs after section styling, so no section closes around a chip. A field the preset lacks, a prompt that
 * already holds the chip in any wording, and an empty `keepEmpty` prompt stay as they are.
 */
export function placeLockedChips<T extends Partial<PromptValues>>(values: T, mark = 0): T {
  const placed: Partial<PromptValues> = { ...values };
  for (const step of STEPS.slice(mark).flat()) {
    if (!('field' in step)) continue;
    const { field, gap, chip, keepEmpty, aloneWhenBlank } = step;
    const text = placed[field];
    if (typeof text !== 'string' || (keepEmpty && text === '')) continue;
    if (templateChipKeys(text).has(chipTokenKey(chip))) continue;
    placed[field] = aloneWhenBlank && !text.trim() ? chip : `${text}${gap}${chip}`;
  }
  return placed as T;
}

/**
 * A whole preset with every step above `mark`: the chips in its texts and the options of its new prompts. An
 * option the new prompt already has stays. The preset can be raw, so a field that is not a map is left alone.
 */
export function runPlacementSteps<T extends object>(preset: T, mark = 0): T {
  const out = { ...preset } as Record<string, unknown>;
  if (isRecord(out.values)) out.values = placeLockedChips(out.values, mark);
  for (const step of STEPS.slice(mark).flat()) {
    if (!('optionsFrom' in step)) continue;
    for (const field of copiedOptions) {
      const map = out[field];
      if (!isRecord(map) || map[step.optionsFrom] === undefined || map[step.optionsTo] !== undefined) continue;
      out[field] = { ...map, [step.optionsTo]: structuredClone(map[step.optionsFrom]) };
    }
  }
  return out as T;
}
