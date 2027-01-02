import {
  defaultCharacterUserPrompt, defaultDiaryUserPrompt, defaultStoryboardUserPrompt, defaultThinkingUserPrompt, OPENING_SCENE_CUE,
} from '@/components/game/GamePrompts';
import type { TurnPlanInput, TurnPrompts, TurnSettings, TurnWeatherInput } from './turnPlan';

/**
 * Shared inputs for the Turn Pipeline's tests. The prompt templates carry recognizable literal text around
 * real chips, so a value rendered from the wrong context — or a template swapped for another pass's — is
 * visible in the assertion rather than hidden behind a realistic-looking wall of prose. The planning and diary
 * user messages are the shipped ones, since their tests read which shipped pieces a turn sends.
 */

export const TEST_PROMPTS: TurnPrompts = {
  locationChange: 'ROUTER <WORLD DESCRIPTION>',
  locationChangeUser: 'Action: <PLAYER ACTION>',
  moveCheck: 'MOVED <WORLD DESCRIPTION>',
  moveCheckUser: 'Moved: <PLAYER ACTION> | <NARRATION>',
  narratedMove: 'CARRIED <WORLD DESCRIPTION>',
  narratedMoveUser: 'Carried: <PLAYER ACTION> | <NARRATION>',
  entityLocation: 'MOVER <WORLD DESCRIPTION> for <CHARACTER NAME>',
  entityLocationUser: 'Move: <CHARACTER NAME> | <PLAYER ACTION> | <NARRATION> | <MOVE STATE> | <MOVE OPTIONS>\n\n<REPLY FORMAT>',
  thinking: 'THINK <WORLD DESCRIPTION>',
  thinkingUser: defaultThinkingUserPrompt,
  director: 'DIRECTOR <WORLD DESCRIPTION> <ACTIVE CHARACTER GUIDANCE>',
  directorUser: 'Last: <NARRATION> | Now: <PLAYER ACTION><SKILLS|pre="\n\n">',
  character: 'CHARACTER <WORLD DESCRIPTION> as <CHARACTER NAME>',
  characterUser: defaultCharacterUserPrompt,
  storyboard: 'STORYBOARD <WORLD DESCRIPTION>',
  storyboardUser: defaultStoryboardUserPrompt,
  narrationUser: 'Player: <PLAYER ACTION>',
  oocDirective: 'OOC RIDER',
  actionList: 'ACTION LIST\n<LISTED ACTIONS>',
  effects: 'EFFECTS\n<HELD EFFECTS>',
  skills: '<SKILLS>',
  inlinePlan: 'PLAN INLINE',
  turnPlan: '<TURN PLAN|pre="TURN PLAN\n">',
  openingCue: OPENING_SCENE_CUE,
  choices: 'CHOICES <WORLD DESCRIPTION> <ENTITIES>',
  choicesUser: 'Choices: <PLAYER ACTION> | <NARRATION>',
  statPick: 'PICK <STATS DESCRIPTION>\n<REPLY FORMAT>',
  statPickUser: 'Pick: <NARRATION>',
  statUpdates: 'STATS <WORLD DESCRIPTION>',
  statUpdatesUser: 'Stats: <PLAYER ACTION> | <NARRATION>',
  statText: { system: null, user: null },
  summary: 'SUMMARY <WORLD DESCRIPTION>',
  summaryUser: 'Digest: <PLAYER ACTION> | <NARRATION>',
  timePassed: 'TIME <WORLD DESCRIPTION>',
  timePassedUser: 'Time: <PLAYER ACTION> | <NARRATION>\n\n<REPLY FORMAT>',
  openingTime: 'OPENING <WORLD DESCRIPTION>',
  openingTimeUser: 'Opening: <NARRATION>',
  weather: 'WEATHER <WORLD DESCRIPTION>',
  weatherUser: 'Weather: <PLAYER ACTION> | <NARRATION>\n\n<REPLY FORMAT>',
  diary: 'DIARY <WORLD DESCRIPTION>',
  diaryUser: defaultDiaryUserPrompt,
  discoverEntity: 'DISCOVER <WORLD DESCRIPTION>',
  discoverEntityUser: 'Note: <CHARACTER NAME>\n\n<FIRST PASSAGE>\n\n<LATER MATERIAL>',
  sceneTags: 'TAGS <WORLD DESCRIPTION>',
  sceneTagsUser: 'Draw: <NARRATION> | In frame: <IN FRAME>',
  inventory: 'ITEMS <WORLD DESCRIPTION>',
  inventoryUser: 'Items: <PLAYER ACTION> | <NARRATION>\n\n<REPLY FORMAT>',
  itemPick: 'ITEMPICK\n\n<REPLY FORMAT>',
  itemPickUser: 'Item pick: <PLAYER ACTION> | <NARRATION>',
  skillUses: 'SKILLUSES\n\n<SKILLS>',
  skillUsesUser: 'Skill uses: <PLAYER ACTION> | <NARRATION>\n\n<REPLY FORMAT>',
  itemDescription: 'DESCRIBE <WORLD DESCRIPTION>',
  itemDescriptionUser: 'Describe: <ITEM> | <NARRATION>',
};

/** Everything on — the shape the parity capture ran in, so switching one thing off isolates it. */
export const TEST_SETTINGS: TurnSettings = {
  thinkingMode: 'staged',
  concurrentTurnRequests: true,
  choicesEnabled: true,
  statUpdatesEnabled: true,
  worldStatPrompt: false,
  statCount: 3,
  locationChangeEnabled: true,
  locationAutoApply: true,
  entityMovement: true,
  aiClock: true,
  memoryDigests: true,
  characterDiaries: true,
  describeCharacters: true,
  // The parity capture's world had no items.
  inventoryDue: false,
  inventoryTextPass: false, inventorySlots: [], skillUsesDue: false, skillUsesTextPass: false, entityLocationTextPass: false, clockTextPass: false, weatherTextPass: false,
  imageAttachments: false,
  promptAttachments: {},
  language: 'English',
  stripLinksAndImages: false,
};

/** A world with Weather on, raining, allowing Rain and Storm; the start weather was not authored. */
export const RAIN_WEATHER: TurnWeatherInput = { current: 'rain', offered: ['clear', 'rain', 'storm'], startWeatherSet: false };

/** A mid-story turn with somewhere to go, overridable field by field. */
export const testInput = (
  over: Partial<TurnPlanInput> = {},
  settings: Partial<TurnSettings> = {},
): TurnPlanInput => ({
  action: 'I read the notices.',
  isGameStarted: true,
  destinationCount: 2,
  locationCount: 3,
  hasCurrentLocation: true,
  prompts: TEST_PROMPTS,
  ...over,
  settings: { ...TEST_SETTINGS, ...settings },
});
