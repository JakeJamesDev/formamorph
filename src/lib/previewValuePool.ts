import { lengthGuidance, type ParagraphLimit } from './outputLength';
import { type SectionStyle } from './promptPresets';
import { markdownGuidance, activeCharacterGuidance } from '@/components/game/GamePrompts';
import { languageDirective, type LanguageSurface } from './languages';
import { DISCOVER_LATER_LABEL, DISCOVER_PASSAGE_LABEL } from './runtimeCharacters';
import { chipValues, entityStatsField } from './chipValues/chipValues';
import { sampleChipScene } from './chipValues/sampleScene';
import { layerValues, type TokenValues, type ValueLookup } from './promptValues';
import {
  EQUIPMENT_SLOTS_CHIP, HELD_EFFECTS_CHIP, ITEM_CHIP, ITEM_EFFECTS_CHIP, LISTED_ACTIONS_CHIP, SKILL_EFFECTS_CHIP, SKILLS_CHIP, TURN_PLAN_CHIP,
} from './promptVariables';
import { toldLines, type ToldAction } from './actionList';
import { skillsBlock, type SkillOutcomeTable } from './skillOutcomes';
import { skillPassReady, skillStatRows, type SkillStats } from './skillPass';
import { createStatRequest, type StatRequestSnapshot, type StatRequestTarget } from './statRequest';
import type { TurnPassSubject, TurnWeatherInput } from './turnPipeline/turnPlan';
import type { WorldCalendar } from './gameClock';
import { SUBJECT_VALUES } from './helperPrompts';
import type { Entity } from '@/types';

/**
 * The one pool the prompt editor's Preview draws on, in two layers.
 *
 * **Derived** values are computed from the player's own settings and are therefore real wherever they are
 * shown — the length, markdown and cast-size guidance a prompt would actually receive. They need no game.
 *
 * **Sample** values stand in for what only a playthrough can supply. The scene values (world, stats, places,
 * people, lore, clock) come from Chip Values over the sample world, so they render the way play renders
 * them; the per-turn values come from the sample turn. The pane badges them.
 *
 * Both the in-game path and the Settings fallback compose from here. Nothing here reaches a model; it is
 * display-only.
 */

/** Which tokens the derived layer owns — real settings values, never sampled. */
export const DERIVED_TOKENS = ['<LENGTH GUIDANCE>', '<MARKDOWN GUIDANCE>', '<ACTIVE CHARACTER GUIDANCE>', '<LANGUAGE>'];

/**
 * The sample playthrough's current beat — the values only a live turn supplies. The Anatomy hub cans this
 * same beat as its pipeline material (anatomyPreview.ts), so the editor's Preview pane and the hub cannot
 * tell two different stories about one token.
 */
export const SAMPLE_TURN = {
  /** This turn's action, as the player typed it. */
  action: 'I take the map and start down toward the causeway.',
  /** The narration the model answered with, which every post-narration pass reads. */
  narration:
    'The stair takes you down past the lamp and out onto the flats, where the causeway stones are showing black and streaming. Behind you Wren has not moved, but she is watching, the pole idle across her knees.',
  /** Who the scene composer put in frame — entities only, which is all the real cast can resolve to. */
  sceneCast: ['Wren'],
  /** The cast member the staged passes single out. */
  character: {
    name: 'Wren',
    summary: 'The lamp-keeper who works the Landing rail; unhurried, and watches the water more than she says.',
  },
  /** The item the narration adds. */
  newItem: 'Scraping Pole',
  /** The items whose stat changes the game applies itself. */
  statItems: ['Brass Compass', 'Kelp Tonic'],
  /** The Skill whose stat change the game applies itself. */
  skillStats: [{ holder: 'Wren', skill: 'Steady the Boat', own: [], reached: ['resolve'] }] satisfies SkillStats[],
  /** The world's equipment slots. */
  slots: ['Head', 'Torso', 'Hands'],
  /** The panel actions the send tells the AI. */
  toldActions: [
    { facts: { kind: 'use', item: { key: 'lamp-oil', name: 'Lamp Oil' }, instanceId: 'c1' }, count: 1 },
    { facts: { kind: 'give', item: { key: 'map', name: 'Tide Map' }, quantity: 1, to: { id: 'wren', name: 'Wren' } }, count: 1 },
  ] satisfies ToldAction[] as ToldAction[],
  /** The player's own Effects, as the Effects block words them. */
  heldEffects: '- Salt Chill (2 hours left): Wet clothes cling and draw the warmth out of the body.',
  /** The plan that a planning mode hands the narration, which an earlier request's model wrote. */
  turnPlan: `- The traveler pockets the map and leaves the Landing for the stair.
- Wren does not follow. She says the water is still going out, and to be back before it turns.
- The causeway stones are showing; Harrow's stall is still shut.
- The beat to land: the leaving itself, and Wren watching them go.`,
  /** How each Skill of everyone present would turn out. */
  skills: [{
    user: { kind: 'entity', id: 'preview-wren' }, name: 'Wren',
    rows: [{
      skill: { id: 'steady', name: 'Steady the Boat', description: '', target: 'everyone', rows: [] },
      name: 'Steady the Boat', description: 'Holds the ferry level through rough water.', reach: 'everyone here', outcome: { kind: 'rolled', hit: true },
    }],
  }] satisfies SkillOutcomeTable as SkillOutcomeTable,
};

/** The sample turn's stat request, over the sample world's global stats. It gives no values of its own, so the
 *  stats shown stay those of the preview's own pool. */
export const SAMPLE_STAT_REQUEST: StatRequestSnapshot = { ...createStatRequest(sampleChipScene().stats), context: () => undefined };

/** The singled-out character's own stats, as the Character request carries them. */
export const SAMPLE_CHARACTER_STATS = ((): string => {
  const scene = sampleChipScene();
  const entity = scene.entities.find(({ name }) => name === SAMPLE_TURN.character.name);
  return entity ? entityStatsField(scene, entity) : '';
})();

/** What a preview draws the Locked Chips and the JSON shapes from: the example turn, or the turn a running game would send now. */
export interface PreviewTurn {
  /** The names of the world's equipment slots. */
  slots: string[];
  weather: TurnWeatherInput;
  /** The world's calendar, which a told clock correction reads its daypart from. */
  calendar?: WorldCalendar;
  statRequest: StatRequestSnapshot;
  /** The items whose stat changes the game applies itself. */
  statItems: string[];
  skillStats: SkillStats[];
  /** The stats a Skill row may name; the request's own without it. */
  skillRowStats?: readonly Pick<StatRequestTarget, 'id' | 'plainName'>[];
  skills: SkillOutcomeTable;
  toldActions: ToldAction[];
  heldEffects: string;
  /** Who is present, each with their own stats field. The one-character prompts show the first. */
  present: { entity: Entity; stats: string }[];
  /** Who the location request asks. */
  moves: TurnPassSubject[];
}

/** What a running game lends Settings: its chip values and the turn it would send. */
export interface LivePreview {
  values: TokenValues;
  turn: PreviewTurn;
}

const SAMPLE_CHARACTER: Entity = { id: 'preview-wren', name: SAMPLE_TURN.character.name, aiSummary: SAMPLE_TURN.character.summary };

/** The example turn, which a preview shows outside a game. */
export const SAMPLE_PREVIEW_TURN: PreviewTurn = {
  slots: SAMPLE_TURN.slots,
  weather: { current: 'rain', offered: ['clear', 'rain', 'snow', 'storm', 'brightSun'], startWeatherSet: false },
  statRequest: SAMPLE_STAT_REQUEST,
  statItems: SAMPLE_TURN.statItems,
  skillStats: SAMPLE_TURN.skillStats,
  skills: SAMPLE_TURN.skills,
  toldActions: SAMPLE_TURN.toldActions,
  heldEffects: SAMPLE_TURN.heldEffects,
  present: [{ entity: SAMPLE_CHARACTER, stats: SAMPLE_CHARACTER_STATS }, { entity: { id: 'preview-harrow', name: 'Harrow' }, stats: '' }],
  // The story minute is early evening on day one.
  moves: [{ name: SAMPLE_CHARACTER.name, entity: SAMPLE_CHARACTER, moveClock: 18 * 60 }],
};

/** The turn a preview draws from. The example's part stands in where the live game would send no request. */
export function previewTurnFor(live: PreviewTurn | undefined, tab?: string): PreviewTurn {
  if (!live) return SAMPLE_PREVIEW_TURN;
  const sample = SAMPLE_PREVIEW_TURN;
  return {
    ...live,
    statRequest: live.statRequest.targets.length ? live.statRequest : sample.statRequest,
    toldActions: live.toldActions.length ? live.toldActions : sample.toldActions,
    present: live.present.length ? live.present : sample.present,
    moves: live.moves.length ? live.moves : sample.moves,
    skills: tab === 'skilluses' && !skillPassReady(live.skills) ? sample.skills : live.skills,
  };
}

/** What a rewrite of the singled-out character's note adds: a later turn she took part in. */
const SAMPLE_LATER = 'Wren kept the lamp lit past midnight and asked nothing about the map.';

/** The chips a turn's own data fills. */
const turnChipValues = (turn: PreviewTurn): Record<string, string> => ({
  '<CHARACTER NAME>': turn.present[0].entity.name,
  [ITEM_EFFECTS_CHIP]: turn.statItems.join(', '),
  [SKILL_EFFECTS_CHIP]: skillStatRows(turn.skillStats, turn.skillRowStats ?? turn.statRequest.targets),
  [EQUIPMENT_SLOTS_CHIP]: turn.slots.join(', '),
  // The Skill Updates prompt fills this chip with its own list (see skillsPreviewValue).
  [SKILLS_CHIP]: skillsBlock(turn.skills),
  [LISTED_ACTIONS_CHIP]: toldLines(turn.toldActions, turn.calendar),
  [HELD_EFFECTS_CHIP]: turn.heldEffects,
});

/** The per-turn tokens: what only a live turn supplies, so no scene carries them. */
const TURN_VALUES: Record<string, string> = {
  '<PLAYER ACTION>': SAMPLE_TURN.action,
  '<NARRATION>': SAMPLE_TURN.narration,
  // Joined the way the scene-tags pass joins the real cast.
  '<IN FRAME>': SAMPLE_TURN.sceneCast.join(', '),
  // Headed the way the character-note pass heads them.
  '<FIRST PASSAGE>': `${DISCOVER_PASSAGE_LABEL}\n${SAMPLE_TURN.narration}`,
  '<LATER MATERIAL>': `${DISCOVER_LATER_LABEL}\n${SAMPLE_LATER}`,
  '<SUBJECT>': 'a weathered lamp-keeper on a stone shore',
  '<SUBJECT DESCRIPTION>': 'A weathered lamp-keeper in a salt-stained coat.',
  '<SUBJECT DETAILS>': SUBJECT_VALUES.character['<SUBJECT DETAILS>'],
  // The entity location request renders both empty: the Reply Format chip holds each entity's state and replies.
  '<MOVE STATE>': '',
  '<MOVE OPTIONS>': '',
  [ITEM_CHIP]: SAMPLE_TURN.newItem,
  [TURN_PLAN_CHIP]: SAMPLE_TURN.turnPlan,
  ...turnChipValues(SAMPLE_PREVIEW_TURN),
};

/**
 * Every sampled token: the sample world's scene values from Chip Values, and the sample turn's per-turn
 * values. The derived tokens stay out, so a sample never shadows the player's real setting.
 */
export const SAMPLE_PREVIEW_VALUES: ValueLookup = layerValues(TURN_VALUES, chipValues(sampleChipScene()));

/** Settings the derived layer reads. Exactly the inputs the real guidance functions take. */
export interface DerivedPreviewSettings {
  paragraphLimit: ParagraphLimit;
  maxTokens: number | undefined;
  markdownOutput: boolean;
  sectionStyle: SectionStyle;
  limitActiveCharacters: boolean;
  activeCharacterLimit: number;
  /** The AI Language setting, as the language chip renders it. */
  language: string;
}

/**
 * The language chip's value for one prompt surface. The two surfaces that offer the chip name themselves in
 * the directive, so a preview has to be told which one it is rendering; the pool's own entry is the
 * narration wording, and the choices field layers this over it.
 */
export function languagePreviewValue(surface: LanguageSurface, language: string): Record<string, string> {
  return { '<LANGUAGE>': languageDirective(surface, language) };
}

/**
 * The tokens whose real value follows from settings alone, so a preview shows what the model would truly be
 * told rather than a stand-in. Kept out of the sample layer — a sample here would quietly shadow the truth.
 */
export function derivedPreviewValues(s: DerivedPreviewSettings): Record<string, string> {
  return {
    '<LENGTH GUIDANCE>': lengthGuidance(s.paragraphLimit, s.maxTokens),
    '<MARKDOWN GUIDANCE>': markdownGuidance(s.markdownOutput),
    '<ACTIVE CHARACTER GUIDANCE>': activeCharacterGuidance(s.limitActiveCharacters, s.activeCharacterLimit),
    ...languagePreviewValue('narration', s.language),
  };
}

/**
 * The values a Preview should use: samples underneath, real settings-derived guidance over them, and a live
 * game's own context over that. Callers pass `live` only when a playthrough is running. A live lookup renders
 * any scene token on its first read, so an in-game token never falls through to the sample world. `turn` fills the
 * chips that no scene carries.
 */
export function composePreviewValues(
  settings: DerivedPreviewSettings,
  live?: TokenValues,
  turn?: PreviewTurn,
): ValueLookup {
  return layerValues(SAMPLE_PREVIEW_VALUES, turn && turnChipValues(previewTurnFor(turn)), derivedPreviewValues(settings), live);
}
