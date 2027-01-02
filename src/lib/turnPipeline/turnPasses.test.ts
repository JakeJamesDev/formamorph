import { describe, it, expect } from 'vitest';
import { TURN_PASSES, TURN_PASS_CAPS, itemDescriptionPass, sceneTagsPass, SCENE_TAGS_EMPTY_CAST, statPassOmits } from './turnPasses';
import { INVENTORY_JSON_FORMAT, INVENTORY_TEXT_FORMAT, inventoryPassSchema } from '@/lib/inventory/pass';
import { ITEM_PICK_FORMAT, PROMPT_TEXT_DEFAULTS, STAT_PICK_FORMAT, defaultMoveCheckPrompt, defaultMoveCheckUserPrompt, defaultOpeningTimeUserPrompt } from '@/components/game/GamePrompts';
import { SKILL_JSON_FORMAT, SKILL_TEXT_FORMAT } from '@/lib/skillPass';
import { weatherSchemaFormat, weatherTextFormat } from '@/lib/weatherPass';
import {
  OPENING_SCENE_CUE, defaultChoicesPrompt,
  defaultStatUpdatesPrompt, defaultStatUpdatesUserPrompt,
} from '@/components/game/GamePrompts';
import { renderPromptTemplate } from '@/lib/promptTemplate';
import { layerValues } from '@/lib/promptValues';
import { placeLockedChips } from '@/lib/lockedChips';
import { joinToken, PROMPT_KIND_USER_VARIABLES } from '@/lib/promptVariables';
import { planTurn } from './planTurn';
import type { ChatMessage, Currency, Entity, GameLocation, PlayerStat } from '@/types';
import type { TurnMaterial, TurnPassId, TurnPassRecord, TurnPassRequest, TurnPassSubject, TurnPlanInput, TurnPrompts, TurnSettings } from './turnPlan';
import { BUILTIN_PRESETS, type SectionStyle } from '@/lib/promptPresets';
import { buildStyledValues } from '@/lib/sectionStyle';
import { runsTile } from '@/lib/requestAnatomy';
import { ownSkillsBlock, skillsBlock, storyboardSkillsBlock, type SkillOutcome, type SkillOutcomeTable } from '@/lib/skillOutcomes';
import { CLOCK_SCHEMA_FORMAT, CLOCK_TEXT_FORMAT, clockReadingSchema } from '@/lib/gameClock';
import { modeSkipsMessage, type SkippableMessage } from '@/lib/narrationMessages';
import { RAIN_WEATHER, TEST_PROMPTS, testInput } from './turnTestInputs';
import { builtinStatTextPrompts, statTextFor } from '@/lib/statTextPrompts';
import { createStatRequest, statRequestSchema } from '@/lib/statRequest';
import { oneRoutine } from '@/test/routines';

// Each pass assembles its own request. These tests call the records directly, with templates whose tokens
// are recognizable, so a token rendered from the wrong context (or a cap that drifts) is visible.

const input = testInput;

const MODES = ['off', 'inline', 'precall', 'staged'] as const;

/** One listed action, and a turn with data for every message after the action. */
const TOLD: TurnPlanInput['toldActions'] = [{ facts: { kind: 'use', item: { key: 'potion', name: 'Healing Potion' }, instanceId: 'c1' }, count: 1 }];
const FULL: Partial<TurnMaterial> = {
  action: 'I wait. [it rains]', effectiveAction: 'I wait. [it rains]', playerEffects: 'Chilled.', turnPlan: 'Bram waits.',
  skillOutcomes: [{ user: { kind: 'you' }, name: 'Player Character', rows: [{
    skill: { id: 'mend', name: 'Mend', description: '', target: 'one', rows: [] }, name: 'Mend', description: '', reach: '', outcome: { kind: 'rolled', hit: true },
  }] }],
};

const BRAM: Entity = { id: 'e1', name: 'Bram', aiSummary: 'The one-armed ferryman.' } as Entity;

const material = (over: Partial<TurnMaterial> = {}): TurnMaterial => ({
  action: 'I read the notices.',
  effectiveAction: 'I read the notices.',
  turnId: 'turn-1',
  // The two context scopes carry different markers, so a pass reading the wrong one is visible.
  ctx: { '<WORLD DESCRIPTION>': 'TURN-LOCATION', '<ENTITIES>': 'ALL ENTITIES' },
  baseCtx: { '<WORLD DESCRIPTION>': 'CURRENT-LOCATION', '<ENTITIES>': 'ALL ENTITIES' },
  sceneEntityTokens: { '<ENTITIES>': 'IN SCENE ONLY' },
  destinations: ['The Far Bank', 'The Sedge Road'],
  narrationSystemPrompt: 'ASSEMBLED NARRATION PROMPT',
  narrationSystemPromptRuns: [],
  historyRuns: [],
  trimmedHistory: [
    { role: 'user', content: 'START GAME' },
    { role: 'assistant', content: 'The dock is damp.' },
  ],
  narration: 'The notices are damp and half-illegible.',
  lastStory: 'The dock is damp.',
  plannerRecap: '',
  turnPlan: '',
  activeCharacterGuidance: 'GUIDANCE',
  directorScene: 'Dusk on the dock.',
  npcCastSize: 2,
  intents: [{ name: 'Bram', text: 'I wait.' }],
  overflow: ['Odette'],
  sceneCast: ['Bram'],
  ...over,
});

const pass = (id: TurnPassId): TurnPassRecord => {
  const record = TURN_PASSES.find((p) => p.id === id);
  if (!record) throw new Error(`no pass record for ${id}`);
  return record;
};

const build = (id: TurnPassId, over: Partial<TurnMaterial> = {}, planOver: Partial<TurnPlanInput> = {}, settings: Partial<TurnSettings> = {}) =>
  pass(id).buildRequest(input(planOver, settings), material(over));

const lastMessage = (id: TurnPassId, over: Partial<TurnMaterial> = {}, planOver: Partial<TurnPlanInput> = {}, settings: Partial<TurnSettings> = {}) => {
  const messages = build(id, over, planOver, settings).messages;
  return messages[messages.length - 1].content;
};

const playerStat = (id: string, name: string): PlayerStat => ({
  id, name, type: 'number', description: '', min: 0, max: 100, value: 80, regen: 0, descriptors: [],
});

describe('the stat request', () => {
  const health = createStatRequest([playerStat('health', 'Health')]);
  /** What a built-in text prompt reads in a turn where the game changes no stat itself. */
  const noEffects = { '<ITEM EFFECTS>': '', '<SKILL EFFECTS>': '' };
  const builtin = (style: SectionStyle) => statTextFor(builtinStatTextPrompts(style), { worldPrompt: false });
  const shipped = (over: Partial<TurnMaterial>, prompts: Partial<TurnPrompts> = {}) =>
    pass('statUpdates').buildRequest(
      input({
        prompts: {
          ...TEST_PROMPTS, statUpdates: defaultStatUpdatesPrompt, statUpdatesUser: defaultStatUpdatesUserPrompt,
          statText: builtin('markdown'), ...prompts,
        },
      }, { statCount: 1 }),
      material(over),
    );

  it('sends the shipped prompts with the schema, and the built-in text pass as the fallback', () => {
    const request = shipped({ statRequest: health });
    const text = builtinStatTextPrompts('markdown');
    expect(request.responseSchema).toEqual(statRequestSchema(health));
    expect(request.systemPrompt).toContain('Your entire output is one JSON object');
    expect(request.systemPrompt).toContain('## Global Stats\n- **Health:** 80/100');
    expect(request.messages[0].content).toContain('0 for every value and maximum it did not move');
    expect(request.textFallback?.systemPrompt).toBe(renderPromptTemplate(text.system, layerValues(material().ctx, health.context, noEffects)));
    expect(request.textFallback?.messages[0].content)
      .toBe(renderPromptTemplate(text.user, { '<NARRATION>': material().narration }));
    expect(request.textFallback?.maxTokens).toBe(32);
    expect(runsTile(request.textFallback!.systemPrompt, request.textFallback!.anatomy!.system)).toBe(true);
  });

  it.each([
    ['labels', 'STATS:', '## Stats'],
    ['xml', '<stats>', '## Stats'],
  ] as const)('runs the text pair of a %s built-in in that style on a schema refusal', (style, marker, markdown) => {
    const request = shipped({ statRequest: health }, { statText: builtin(style) });
    const text = builtinStatTextPrompts(style);
    expect(request.textFallback?.systemPrompt).toBe(renderPromptTemplate(text.system, layerValues(material().ctx, health.context, noEffects)));
    expect(request.textFallback?.systemPrompt).toContain('Your entire output is stat-change lines');
    expect(request.textFallback?.systemPrompt).toContain(marker);
    expect(request.textFallback?.systemPrompt).not.toContain(markdown);
    expect(request.textFallback?.messages[0].content)
      .toBe(renderPromptTemplate(text.user, { '<NARRATION>': material().narration }));
  });

  it('renders every chip from the stat pass context, with the snapshot’s stats over it', () => {
    const prompts = { statUpdates: 'WORLD <WORLD DESCRIPTION> ENTITIES <ENTITIES|inscene> STATS <STATS DESCRIPTION>', statUpdatesUser: 'USER' };
    const statCtx = { '<WORLD DESCRIPTION>': 'KEYED WORLD', '<ENTITIES|inscene>': 'KEYED CAST' };
    const request = shipped({ statRequest: health, statCtx }, prompts);
    expect(request.systemPrompt).toBe('WORLD KEYED WORLD ENTITIES KEYED CAST STATS Health');
    // A turn with no stat context reads the turn's own.
    expect(shipped({ statRequest: health }, prompts).systemPrompt).toContain('WORLD TURN-LOCATION');
  });

  it('sends a user preset as written on both paths, the schema still riding the first', () => {
    const custom = { statUpdates: 'MY STATS <STATS DESCRIPTION>', statUpdatesUser: 'MY USER <NARRATION>', statText: { system: null, user: null } };
    const request = shipped({ statRequest: health }, custom);
    expect(request.responseSchema).toEqual(statRequestSchema(health));
    expect(request.systemPrompt).toBe(request.textFallback?.systemPrompt);
    expect(request.messages).toEqual(request.textFallback?.messages);
    expect(request.systemPrompt.startsWith('MY STATS')).toBe(true);
  });

  it('sends a world’s own Stats prompt as written on the fallback, with the built-in preset’s text user message', () => {
    const text = builtinStatTextPrompts('markdown');
    const request = shipped({ statRequest: health }, {
      statUpdates: 'WORLD STATS <STATS DESCRIPTION>', statText: statTextFor(text, { worldPrompt: true }),
    });
    expect(request.textFallback?.systemPrompt).toBe(request.systemPrompt);
    expect(request.textFallback?.systemPrompt.startsWith('WORLD STATS')).toBe(true);
    expect(request.textFallback?.messages[0].content)
      .toBe(renderPromptTemplate(text.user, { '<NARRATION>': material().narration }));
  });

  it('sends the text pass alone for an endpoint that refused the schema', () => {
    const refused = createStatRequest([playerStat('health', 'Health')], { textPass: true });
    const request = shipped({ statRequest: refused });
    expect(request).not.toHaveProperty('responseSchema');
    expect(request).not.toHaveProperty('textFallback');
    expect(request.systemPrompt).toContain('Your entire output is stat-change lines');
    expect(request.maxTokens).toBe(32);
  });
});

describe('turn pass requests', () => {
  describe('the location router', () => {
    it('resolves the move from the pre-move context and the action alone', () => {
      const request = build('locationAuto');
      // Rendered before the move, so it reads the location the turn began in.
      expect(request.systemPrompt).toBe('ROUTER CURRENT-LOCATION');
      expect(request.messages).toEqual([{ role: 'user', content: 'Action: I read the notices.' }]);
      expect(request.silent).toBe(false);
    });

    it('suggests from the turn context and the narration it just read', () => {
      const request = build('locationSuggest', { narration: 'You climb the ladder.' });
      expect(request.type).toBe('narratedMove');
      expect(request.systemPrompt).toBe('CARRIED TURN-LOCATION');
      expect(request.messages[0].content).toBe('Carried: I read the notices. | You climb the ladder.');
    });

    it('follows a narrated move from the turn context, the action and the narration', () => {
      const request = build('narratedMove', { narration: 'You climb the ladder.' });
      expect(request.type).toBe('narratedMove');
      expect(request.systemPrompt).toBe('CARRIED TURN-LOCATION');
      expect(request.messages).toEqual([{ role: 'user', content: 'Carried: I read the notices. | You climb the ladder.' }]);
    });

    it.each(['narratedMove', 'locationSuggest'] as const)('checks first whether the player left the place they began in (%s)', (id) => {
      const ctx = layerValues(material().ctx, { '<LOCATION|summary.markdown>': '- **name:** The Dock' });
      const prompts = { ...TEST_PROMPTS, moveCheck: defaultMoveCheckPrompt, moveCheckUser: defaultMoveCheckUserPrompt };
      const { check } = build(id, { ctx, narration: 'You climb the ladder.' }, { prompts });
      expect(check?.type).toBe('moveCheck');
      expect(check?.maxTokens).toBe(TURN_PASS_CAPS.moveCheck);
      expect(check?.systemPrompt).toContain('The Dock');
      expect(check?.messages[0].content).toContain('I read the notices.');
      expect(check?.messages[0].content).toContain('You climb the ladder.');
    });

    it('sends the check as the preset words it, and none when it is blank', () => {
      const { check } = build('narratedMove', { narration: 'You climb the ladder.' });
      expect(check?.systemPrompt).toBe('MOVED TURN-LOCATION');
      expect(check?.messages).toEqual([{ role: 'user', content: 'Moved: I read the notices. | You climb the ladder.' }]);
      expect(build('narratedMove', {}, { prompts: { ...TEST_PROMPTS, moveCheck: '' } }).check).toBeUndefined();
    });

    it('sends the opening narration with no action, in the check too', () => {
      const request = build('narratedMove', { narration: 'You wake in the loft.' }, { isGameStarted: false });
      expect(request.check?.messages[0].content).toContain('You wake in the loft.');
      expect(request.check?.messages[0].content).not.toContain('I read the notices.');
      expect(request.messages[0].content).toBe('Carried:  | You wake in the loft.');
    });

    it('waits on the narrated move only while nothing moved the player first', () => {
      expect(pass('narratedMove').isReady?.(material())).toBe(true);
      expect(pass('narratedMove').isReady?.(material({ moved: true }))).toBe(false);
      // The router's own answer is what marks the move.
      expect(pass('locationAuto').fold?.(pass('locationAuto').parseResponse('NONE', material()))).toEqual({});
      expect(pass('locationAuto').fold?.(pass('locationAuto').parseResponse('The Far Bank', material()))).toEqual({ moved: true });
    });

    it('matches the reply against the turn’s navigable destinations', () => {
      expect(pass('locationAuto').parseResponse('The Far Bank', material())).toBe('The Far Bank');
      expect(pass('locationAuto').parseResponse('NONE', material())).toBeNull();
      expect(pass('locationAuto').parseResponse('Atlantis', material())).toBeNull();
    });

    it('reads a reply naming the turn’s own location as no move, though it holds a destination name', () => {
      const here = material({ here: 'The Far Bank Landing' });
      for (const id of ['locationAuto', 'narratedMove', 'locationSuggest'] as const) {
        expect(pass(id).parseResponse('The Far Bank Landing', here)).toBeNull();
      }
    });
  });

  describe('the entity location request', () => {
    const NOON = 12 * 60;
    const FOLLOWER = ['keepFollowing', 'waitHour', 'waitThisDaypart', 'waitNextDaypart', 'partWays'] as TurnPassSubject['moves'];
    const NEWCOMER = ['stay', 'comeAlong'] as TurnPassSubject['moves'];
    const textPass = { entityLocationTextPass: true };
    const FOLLOWER_LINES = [
      'Keep following',
      'Wait here about an hour, until 13:00, afternoon',
      'Wait here until 13:00, when afternoon begins',
      'Wait here until 17:00, when evening begins',
      'Part ways',
    ];
    const entity = (id: string, name: string): Entity => ({ id, name, kind: 'unique', routines: oneRoutine([], 'anywhere') });
    const albus = { name: 'Albus', entity: entity('e1', 'Albus'), moves: FOLLOWER, moveClock: NOON };
    const sylvie = { name: 'Sylvie', entity: entity('e2', 'Sylvie'), moves: NEWCOMER, moveClock: NOON };
    const blackwell: TurnPassSubject = {
      name: 'Blackwell',
      entity: { id: 'e3', name: 'Blackwell', kind: 'unique', locations: ['keep', 'wall', 'tower'] },
      moves: ['stay', 'comeAlong'],
      destinations: [{ id: 'keep', name: 'The Keep' }, { id: 'tower', name: 'The Watchtower' }],
      moveClock: NOON,
    };
    const asking = (...subjects: TurnPassSubject[]) => ({ subjects: { entityLocationAuto: subjects, entityLocationSuggest: subjects } });
    const scene = asking(albus, sylvie, blackwell);

    it('asks every subject in one request, before the move, from the action alone', () => {
      const request = build('entityLocationAuto', scene, {}, textPass);
      expect(pass('entityLocationAuto').fanOut).toBe(false);
      expect(request.type).toBe('entityLocation');
      // <CHARACTER NAME> names the whole list; <MOVE STATE> and <MOVE OPTIONS> render nothing in a saved template.
      expect(request.systemPrompt).toBe('MOVER CURRENT-LOCATION for each character listed');
      expect(request.messages).toEqual([{
        role: 'user',
        content: 'Move: each character listed | I read the notices. |  |  |\n\n'
          + 'The time is 12:00, midday.\n'
          + 'Decide for each character alone. Reply with one row per character: the name, a colon, and one line from their own list. Write nothing else.\n\n'
          + `## Albus\nAlbus is following the player character.\nLines for Albus:\n${FOLLOWER_LINES.map((l) => `- ${l}`).join('\n')}\n\n`
          + '## Sylvie\nSylvie is not with the player character.\nLines for Sylvie:\n- Stay\n- Come along\n\n'
          + '## Blackwell\nBlackwell is not with the player character.\nLines for Blackwell:\n- Stay\n- Come along\n- The Keep\n- The Watchtower',
      }]);
    });

    it('asks after the narration in suggest mode, from the turn context and the narration', () => {
      const request = build('entityLocationSuggest', scene);
      expect(request.systemPrompt).toBe('MOVER TURN-LOCATION for each character listed');
      expect(request.messages[0].content).toContain('| The notices are damp and half-illegible. |');
    });

    it('waits until the turn names subjects, and sends nothing without one', () => {
      for (const id of ['entityLocationAuto', 'entityLocationSuggest'] as const) {
        expect(pass(id).isReady?.(material(asking(sylvie)))).toBe(true);
        expect(pass(id).isReady?.(material(asking()))).toBe(false);
        expect(pass(id).isReady?.(material())).toBe(false);
      }
    });

    it('sends a schema with one field per subject, each from its own lines, with the text request as the fallback', () => {
      const request = build('entityLocationAuto', scene);
      expect(request.responseSchema).toEqual({
        name: 'entity_moves',
        schema: {
          type: 'object', additionalProperties: false, required: ['Albus', 'Sylvie', 'Blackwell'],
          properties: {
            Albus: { type: 'string', enum: FOLLOWER_LINES },
            Sylvie: { type: 'string', enum: ['Stay', 'Come along'] },
            Blackwell: { type: 'string', enum: ['Stay', 'Come along', 'The Keep', 'The Watchtower'] },
          },
        },
      });
      expect(request.messages[0].content).toContain('Reply for each character with the one line from their own list that fits.\n\n## Albus');
      expect(request.textFallback?.messages[0].content).toBe(lastMessage('entityLocationAuto', scene, {}, textPass));
      expect(request.textFallback?.maxTokens).toBeLessThan(request.maxTokens!);
    });

    it('numbers a later namesake, in the request and in the schema', () => {
      const twin = { ...sylvie, entity: entity('e9', 'Sylvie') };
      const request = build('entityLocationAuto', asking(sylvie, twin));
      expect(request.responseSchema?.schema).toMatchObject({ required: ['Sylvie', 'Sylvie (2)'] });
      expect(request.messages[0].content).toContain('## Sylvie (2)\nSylvie (2) is not with the player character.\nLines for Sylvie (2):');
    });

    it('refuses to build without the story clock its time line reads', () => {
      expect(() => build('entityLocationAuto', asking({ name: 'Sylvie', entity: sylvie.entity, moves: NEWCOMER }))).toThrow(/story clock/);
    });

    it('sends the text request alone to an endpoint that refused the schema', () => {
      const request = build('entityLocationAuto', scene, {}, textPass);
      expect(request.responseSchema).toBeUndefined();
      expect(request.textFallback).toBeUndefined();
    });

    it('caps the reply at a row per subject, each sized to its longest line', () => {
      const cap = (...subjects: TurnPassSubject[]) => build('entityLocationAuto', asking(...subjects), {}, textPass).maxTokens!;
      expect(cap(albus)).toBeGreaterThan(cap(sylvie));
      expect(cap(albus, sylvie)).toBeGreaterThan(cap(albus));
      const far = { ...blackwell, destinations: [{ id: 'x', name: 'The Long Watchtower Above the Northern Gate' } as GameLocation] };
      expect(cap(far)).toBeGreaterThan(cap({ ...blackwell, destinations: [] }));
    });

    it('rides the batch without a status label of its own, and shows in the request capture', () => {
      const request = build('entityLocationAuto', scene);
      expect(request.quiet).toBe(true);
      expect(request.silent).toBe(false);
    });

    describe('reads each subject’s reply against its own options only', () => {
      const read = (raw: string, over = scene) => pass('entityLocationAuto').parseResponse(raw, material(over));
      const moves = (raw: string, over = scene) => (read(raw, over) as { entity: Entity; move: unknown }[]).map(({ entity: e, move }) => [e.id, move]);

      it('in the schema form, with mixed replies', () => {
        expect(moves('{"Albus": "Wait here until 17:00, when evening begins", "Sylvie": "Come along", "Blackwell": "The Watchtower"}'))
          .toEqual([['e1', 'waitNextDaypart'], ['e2', 'comeAlong'], ['e3', { goTo: 'tower' }]]);
        expect(moves('```json\n{"Albus":"Part ways","Sylvie":"Stay","Blackwell":"Stay"}\n```'))
          .toEqual([['e1', 'partWays'], ['e2', 'stay'], ['e3', 'stay']]);
      });

      it('in the text form, one row per subject', () => {
        expect(moves('Albus: Keep following\n- **Sylvie:** Come along.\nblackwell: The Keep'))
          .toEqual([['e1', 'keepFollowing'], ['e2', 'comeAlong'], ['e3', { goTo: 'keep' }]]);
        // The first row for a subject wins.
        expect(moves('Sylvie: Come along\nSylvie: Stay', asking(sylvie))).toEqual([['e2', 'comeAlong']]);
      });

      it('leaves a subject the reply omits where it is', () => {
        expect(moves('{"Sylvie": "Come along"}')).toEqual([['e1', null], ['e2', 'comeAlong'], ['e3', null]]);
        expect(moves('Sylvie: Come along')).toEqual([['e1', null], ['e2', 'comeAlong'], ['e3', null]]);
        expect(moves('NONE')).toEqual([['e1', null], ['e2', null], ['e3', null]]);
      });

      it('ignores a character the request did not ask about', () => {
        expect(moves('{"Corvin": "Come along", "Sylvie": "Stay"}')).toEqual([['e1', null], ['e2', 'stay'], ['e3', null]]);
        expect(moves('Corvin: Come along\nSylvie: Stay')).toEqual([['e1', null], ['e2', 'stay'], ['e3', null]]);
      });

      it('matches a line only from the subject’s own list', () => {
        // A follower is never offered "come along"; Sylvie is never offered a place.
        expect(moves('{"Albus": "Come along", "Sylvie": "The Watchtower", "Blackwell": "The Barrow"}'))
          .toEqual([['e1', null], ['e2', null], ['e3', null]]);
        expect(moves('{"Albus": 3}')).toEqual([['e1', null], ['e2', null], ['e3', null]]);
      });

      it('maps a numbered namesake back to its own entity', () => {
        const twin = { ...sylvie, entity: entity('e9', 'Sylvie') };
        expect(moves('{"Sylvie": "Stay", "Sylvie (2)": "Come along"}', asking(sylvie, twin))).toEqual([['e2', 'stay'], ['e9', 'comeAlong']]);
        expect(moves('Sylvie (2): Come along\nSylvie: Stay', asking(sylvie, twin))).toEqual([['e2', 'stay'], ['e9', 'comeAlong']]);
      });

      it('against the clock the request was sent at', () => {
        const late = asking({ ...albus, moveClock: 20 * 60 });
        // At 20:00 the ends move: a line read against noon's clock no longer matches.
        expect(moves('Albus: Wait here until 06:00, when dawn begins', late)).toEqual([['e1', 'waitThisDaypart']]);
        expect(moves('Albus: Wait here until 13:00, when afternoon begins', late)).toEqual([['e1', null]]);
      });
    });
  });
  describe('the narration', () => {
    it('takes the assembled system prompt and appends its user turn to the trimmed history', () => {
      const request = build('narration', {}, {}, { thinkingMode: 'off' });
      expect(request.systemPrompt).toBe('ASSEMBLED NARRATION PROMPT');
      expect(request.messages.slice(0, 2)).toEqual(material().trimmedHistory);
      expect(request.messages).toHaveLength(3);
      expect(request.maxTokens).toBeNull();
    });

    it('applies the user template only with thinking off', () => {
      expect(lastMessage('narration', {}, {}, { thinkingMode: 'off' })).toBe('Player: I read the notices.');
      for (const mode of ['precall', 'inline', 'staged'] as const) {
        expect(lastMessage('narration', {}, {}, { thinkingMode: mode })).toContain('I read the notices.');
        expect(lastMessage('narration', {}, {}, { thinkingMode: mode })).not.toContain('Player: ');
      }
    });

    it('rides the OOC rider on bracket turns only, and only with thinking off', () => {
      const bracket = { action: 'I wait. [make her leave]', effectiveAction: 'I wait. [make her leave]' };
      expect(lastMessage('narration', bracket, {}, { thinkingMode: 'off' })).toBe('Player: I wait. [make her leave]\n\nOOC RIDER');
      expect(lastMessage('narration', {}, {}, { thinkingMode: 'off' })).not.toContain('OOC RIDER');
      expect(lastMessage('narration', bracket, {}, { thinkingMode: 'staged' })).not.toContain('OOC RIDER');
      // An empty rider prompt adds nothing, even on a bracket turn.
      expect(
        lastMessage('narration', bracket, { prompts: { ...TEST_PROMPTS, oocDirective: '  ' } }, { thinkingMode: 'off' }),
      ).toBe('Player: I wait. [make her leave]');
    });

    describe('told panel actions', () => {
      const potion = { key: 'potion', name: 'Healing Potion' };
      const told: TurnPlanInput['toldActions'] = [
        { facts: { kind: 'use', item: potion, instanceId: 'c1' }, count: 2 },
        { facts: { kind: 'give', item: { key: 'coin', name: 'Coin' }, quantity: 3, to: { id: 'bram', name: 'Bram' } }, count: 1 },
      ];

      it('ends the request with the wrapper and one line per told entry, with thinking off', () => {
        expect(lastMessage('narration', {}, { toldActions: told }, { thinkingMode: 'off' })).toBe(
          'Player: I read the notices.\n\nACTION LIST\n- Used Healing Potion ×2\n- Gave 3× Coin to Bram',
        );
      });

      it('follows the direction rider on a bracket turn', () => {
        const bracket = { action: 'I wait. [make her leave]' };
        expect(lastMessage('narration', bracket, { toldActions: told.slice(0, 1) }, { thinkingMode: 'off' })).toBe(
          'Player: I wait. [make her leave]\n\nOOC RIDER\n\nACTION LIST\n- Used Healing Potion ×2',
        );
      });

      it('adds nothing with no told entries, or with thinking on', () => {
        expect(lastMessage('narration', {}, { toldActions: [] }, { thinkingMode: 'off' })).toBe('Player: I read the notices.');
        for (const mode of ['precall', 'inline', 'staged'] as const) {
          const message = lastMessage('narration', {}, { toldActions: told }, { thinkingMode: mode });
          expect([mode, message.includes('ACTION LIST'), message.includes('Healing Potion')]).toEqual([mode, false, false]);
        }
      });

      it('sends the lines alone under the chip alone', () => {
        expect(
          lastMessage('narration', {}, { toldActions: told.slice(0, 1), prompts: { ...TEST_PROMPTS, actionList: '<LISTED ACTIONS>' } }, { thinkingMode: 'off' }),
        ).toBe('Player: I read the notices.\n\n- Used Healing Potion ×2');
      });

      it('keeps an empty action with its template, then the block (Q33)', () => {
        expect(lastMessage('narration', { action: '', effectiveAction: '' }, { action: '', toldActions: told.slice(0, 1) }, { thinkingMode: 'off' }))
          .toBe('Player: \n\nACTION LIST\n- Used Healing Potion ×2');
      });

      it('reaches no other pass (Q8)', () => {
        const subject = { name: 'Bram', entity: BRAM, moves: [], moveClock: 0 };
        for (const record of TURN_PASSES) {
          if (record.id === 'narration') continue;
          const subjects = { entityLocationAuto: [subject], entityLocationSuggest: [subject] };
          const request = record.buildRequest(input({ toldActions: told, weather: RAIN_WEATHER }, { thinkingMode: 'off' }), material({ subject, subjects }));
          const text = [request.systemPrompt, ...request.messages.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)))].join('\n');
          expect([record.id, text.includes('ACTION LIST'), text.includes('Healing Potion')]).toEqual([record.id, false, false]);
        }
      });

      it('marks the wrapper as its own editor and the lines as its chip', () => {
        const request = build('narration', {}, { toldActions: told }, { thinkingMode: 'off' });
        const content = request.messages[request.messages.length - 1].content as string;
        const runs = request.anatomy!.messages[request.messages.length - 1];
        expect(runsTile(content, runs)).toBe(true);
        const textOf = (label: string) => runs.filter((r) => (r.contextLabel ?? r.source) === label).map((r) => content.slice(r.start, r.end));
        expect(textOf('action-list')).toEqual(['ACTION LIST\n']);
        expect(textOf('listed-actions')).toEqual(['- Used Healing Potion ×2\n- Gave 3× Coin to Bram']);
      });
    });

    describe("the player's Effects", () => {
      const playerEffects = '- Fire Tonic (3 hours left): Warms the blood.\n- Poisoned: Venom works through the blood.';

      it('ends the request with the Effects line and the player’s Effects, with thinking off', () => {
        expect(lastMessage('narration', { playerEffects }, {}, { thinkingMode: 'off' })).toBe(`Player: I read the notices.\n\nEFFECTS\n${playerEffects}`);
      });

      it('follows the told panel actions', () => {
        const told: TurnPlanInput['toldActions'] = [{ facts: { kind: 'use', item: { key: 'potion', name: 'Healing Potion' }, instanceId: 'c1' }, count: 1 }];
        expect(lastMessage('narration', { playerEffects }, { toldActions: told }, { thinkingMode: 'off' }))
          .toBe(`Player: I read the notices.\n\nACTION LIST\n- Used Healing Potion\n\nEFFECTS\n${playerEffects}`);
      });

      it('adds nothing when the player holds none, or with thinking on', () => {
        expect(lastMessage('narration', { playerEffects: '' }, {}, { thinkingMode: 'off' })).toBe('Player: I read the notices.');
        expect(lastMessage('narration', {}, {}, { thinkingMode: 'off' })).toBe('Player: I read the notices.');
        for (const mode of ['precall', 'inline', 'staged'] as const) {
          const message = lastMessage('narration', { playerEffects }, {}, { thinkingMode: mode });
          expect([mode, message.includes('EFFECTS'), message.includes('Fire Tonic')]).toEqual([mode, false, false]);
        }
      });

      it('sends the lines alone under the chip alone', () => {
        expect(lastMessage('narration', { playerEffects }, { prompts: { ...TEST_PROMPTS, effects: '<HELD EFFECTS>' } }, { thinkingMode: 'off' }))
          .toBe(`Player: I read the notices.\n\n${playerEffects}`);
      });

      it('reaches no other pass', () => {
        const subject = { name: 'Bram', entity: BRAM, moves: [], moveClock: 0 };
        for (const record of TURN_PASSES) {
          if (record.id === 'narration') continue;
          const subjects = { entityLocationAuto: [subject], entityLocationSuggest: [subject] };
          const request = record.buildRequest(input({ weather: RAIN_WEATHER }, { thinkingMode: 'off' }), material({ subject, subjects, playerEffects }));
          const text = [request.systemPrompt, ...request.messages.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content)))].join('\n');
          expect([record.id, text.includes('Fire Tonic')]).toEqual([record.id, false]);
        }
      });

      it('marks the Effects line as its own editor and the lines as its chip', () => {
        const request = build('narration', { playerEffects }, {}, { thinkingMode: 'off' });
        const content = request.messages[request.messages.length - 1].content as string;
        const runs = request.anatomy!.messages[request.messages.length - 1];
        expect(runsTile(content, runs)).toBe(true);
        const textOf = (label: string) => runs.filter((r) => (r.contextLabel ?? r.source) === label).map((r) => content.slice(r.start, r.end));
        expect(textOf('effects')).toEqual(['EFFECTS\n']);
        expect(textOf('held-effects')).toEqual([playerEffects]);
      });
    });

    it('rides the inline think directive in inline mode only', () => {
      expect(lastMessage('narration', {}, {}, { thinkingMode: 'inline' })).toBe('I read the notices.\n\nPLAN INLINE');
      for (const thinkingMode of ['off', 'precall', 'staged'] as const) {
        expect(lastMessage('narration', { turnPlan: 'Scene: dusk.' }, {}, { thinkingMode })).not.toContain('PLAN INLINE');
      }
    });

    it('attaches the turn plan as stage directions, after the action', () => {
      const withPlan = lastMessage('narration', { turnPlan: 'Scene: dusk.' }, {}, { thinkingMode: 'staged' });
      expect(withPlan).toBe('I read the notices.\n\nTURN PLAN\nScene: dusk.');
      expect(lastMessage('narration', {}, {}, { thinkingMode: 'staged' })).toBe('I read the notices.');
    });

    it('sends the opening cue verbatim, and maps the legacy sentinel to the default cue', () => {
      const opening = { isGameStarted: false };
      expect(lastMessage('narration', { action: 'Begin at the dock.' }, opening, { thinkingMode: 'off' })).toBe(
        'Player: Begin at the dock.',
      );
      expect(lastMessage('narration', { action: 'START GAME' }, opening, { thinkingMode: 'off' })).toBe(
        `Player: ${OPENING_SCENE_CUE}`,
      );
    });

    it('maps the legacy sentinel to the world’s own cue when it has one', () => {
      // An old save's history holds the sentinel, so the re-sent opening has to resolve the same way a
      // fresh pre-fill would — the world's cue, not the shipped one.
      const worldCue = 'You wake in the reed-beds with the tide already climbing.';
      const message = lastMessage(
        'narration',
        { action: 'START GAME' },
        { isGameStarted: false, prompts: { ...TEST_PROMPTS, openingCue: worldCue } },
        { thinkingMode: 'off' },
      );
      expect(message).toBe(`Player: ${worldCue}`);
    });

    it('gives the opening-time pass the authored opening action, and nothing for a cue with no time', () => {
      const opening = { isGameStarted: false, prompts: { ...TEST_PROMPTS, openingTimeUser: defaultOpeningTimeUserPrompt } };
      const authored = lastMessage('openingTime', { action: 'Two hours past noon, I reach the gate. [keep it tense]' }, opening);
      expect(authored).toMatch(/How the Story Opens\s+Two hours past noon, I reach the gate\./i);
      expect(authored).not.toContain('[keep it tense]');
      for (const action of ['START GAME', OPENING_SCENE_CUE]) {
        expect([action, lastMessage('openingTime', { action }, opening)]).not.toContainEqual(expect.stringMatching(/How the Story Opens/i));
      }
    });
  });

  describe('the planning stages', () => {
    it('renders the director against the turn context plus the active-character guidance', () => {
      const request = build('director');
      expect(request.systemPrompt).toBe('DIRECTOR TURN-LOCATION GUIDANCE');
      expect(request.messages[0].content).toBe('Last: The dock is damp. | Now: I read the notices.');
      expect(request.maxTokens).toBe(TURN_PASS_CAPS.director);
    });

    it('gives the director a placeholder when there is no story yet', () => {
      expect(build('director', { lastStory: '' }).messages[0].content).toBe('Last: N/A | Now: I read the notices.');
    });

    it('names the character it is asking for in that pass’s system prompt', () => {
      const request = build('character', { subject: { name: 'Bram', stance: 'at the stern', entity: BRAM } });
      expect(request.systemPrompt).toBe('CHARACTER TURN-LOCATION as Bram');
      expect(request.messages[0].content).toContain('You are Bram.');
      expect(request.messages[0].content).toContain('The one-armed ferryman.');
      expect(request.messages[0].content).toContain('Where I am now: at the stern');
      expect(request.maxTokens).toBe(TURN_PASS_CAPS.character);
    });

    it("sends the character's own stats in its identity block, and the diary pass none", () => {
      const stats = '  - **stats:**\n    - **Vigor:** 12/100 (Spent)\n';
      const subject = { name: 'Bram', entity: BRAM, stats };
      expect(build('character', { subject }).messages[0].content)
        .toContain('The one-armed ferryman.\n  - **stats:**\n    - **Vigor:** 12/100 (Spent)\n\n');
      expect(lastMessage('diary', { subject })).not.toContain('Vigor');
    });

    it('refuses to build a fan-out request with no subject', () => {
      expect(() => build('character')).toThrow(/subject/);
      expect(() => build('diary')).toThrow(/subject/);
      expect(() => build('discoverEntity')).toThrow(/subject/);
    });

    it('hands the storyboarder the scene, the intents and the overflow', () => {
      const content = build('storyboard').messages[0].content;
      expect(content).toContain('Scene: Dusk on the dock.');
      expect(content).toContain('- Bram: I wait.');
      expect(content).toContain('Also present: Odette');
      expect(build('storyboard').maxTokens).toBe(TURN_PASS_CAPS.storyboard);
    });

    it('leads the precall planner with its banded recap when there is one', () => {
      expect(lastMessage('thinking', { plannerRecap: 'EARLIER: a long walk.' })).toMatch(
        /^EARLIER: a long walk\.\n\nWhat just happened:\nThe dock is damp\./,
      );
      expect(lastMessage('thinking')).toMatch(/^What just happened:/);
      expect(build('thinking').maxTokens).toBe(TURN_PASS_CAPS.thinking);
    });

    describe('on the opening turn', () => {
      const opening = { isGameStarted: false };
      const openingTurn = { action: 'Begin at the dock.', effectiveAction: 'START GAME', lastStory: '' };
      const subject = { subject: { name: 'Bram', stance: 'at the stern', entity: BRAM } };

      it('plans from the cue the story opens on, in every planning pass', () => {
        expect(lastMessage('thinking', openingTurn, opening)).toContain("The player's next action: Begin at the dock.");
        expect(lastMessage('director', openingTurn, opening)).toBe('Last: N/A | Now: Begin at the dock.');
        expect(lastMessage('character', { ...openingTurn, ...subject }, opening)).toContain('Begin at the dock.');
        expect(lastMessage('storyboard', openingTurn, opening)).toContain('Begin at the dock.');
        for (const id of ['thinking', 'director', 'character', 'storyboard'] as const) {
          expect(lastMessage(id, { ...openingTurn, ...subject }, opening)).not.toContain('START GAME');
        }
      });

      it('maps the legacy sentinel to the world’s own cue for the planner', () => {
        const worldCue = 'You wake in the reed-beds with the tide already climbing.';
        const legacy = { ...openingTurn, action: 'START GAME' };
        expect(lastMessage('thinking', legacy, { ...opening, prompts: { ...TEST_PROMPTS, openingCue: worldCue } }))
          .toContain(`The player's next action: ${worldCue}`);
      });

      it('leaves the passes after the narration on the stand-in', () => {
        expect(build('choices', openingTurn, opening).messages[0].content).toContain('Choices: START GAME |');
      });
    });

  });

  describe('the post-narration passes', () => {
    it('shows the choices writer only who is in the scene', () => {
      // The scene override must beat the location roster, or choices can act for someone who is not here.
      expect(build('choices').systemPrompt).toBe('CHOICES TURN-LOCATION IN SCENE ONLY');
      expect(build('choices').messages[0].content).toBe('Choices: I read the notices. | The notices are damp and half-illegible.');
    });

    it('renders the choices language directive where the template puts its chip', () => {
      const withChip = { prompts: { ...TEST_PROMPTS, choices: 'CHOICES <WORLD DESCRIPTION> <ENTITIES>\n\n<LANGUAGE>' } };
      expect(build('choices', {}, withChip, { language: 'French' }).systemPrompt)
        .toBe('CHOICES TURN-LOCATION IN SCENE ONLY\n\nWrite all choices in French.');
      const lead = { prompts: { ...TEST_PROMPTS, choices: '<LANGUAGE>\n\nCHOICES <WORLD DESCRIPTION> <ENTITIES>' } };
      expect(build('choices', {}, lead, { language: 'French' }).systemPrompt)
        .toBe('Write all choices in French.\n\nCHOICES TURN-LOCATION IN SCENE ONLY');
    });

    it('gives a chipless choices template no directive, whatever the language', () => {
      for (const language of ['French', 'pirate speak', 'Japanese']) {
        expect(build('choices', {}, {}, { language }).systemPrompt).not.toContain('Write all choices in');
      }
    });

    it('resolves the choices chip to nothing for English, leaving no dangling blank lines', () => {
      const withChip = { prompts: { ...TEST_PROMPTS, choices: 'CHOICES <WORLD DESCRIPTION> <ENTITIES>\n\n<LANGUAGE>' } };
      for (const language of ['', '   ', 'english', 'ENGLISH', ' English ']) {
        expect(build('choices', {}, withChip, { language }).systemPrompt)
          .toBe('CHOICES TURN-LOCATION IN SCENE ONLY');
      }
    });

    it('reads a padded value as the bare language name', () => {
      const withChip = { prompts: { ...TEST_PROMPTS, choices: 'CHOICES <WORLD DESCRIPTION> <ENTITIES>\n\n<LANGUAGE>' } };
      expect(build('choices', {}, withChip, { language: ' French ' }).systemPrompt)
        .toBe('CHOICES TURN-LOCATION IN SCENE ONLY\n\nWrite all choices in French.');
    });

    it('renders the default choices template exactly as it shipped, in both language arms', () => {
      const shipped = { prompts: { ...TEST_PROMPTS, choices: defaultChoicesPrompt } };
      const render = (language: string) => build('choices', {}, shipped, { language }).systemPrompt;
      const english = render('English');
      // The chip takes its own blank lines with it: the prompt still ends on the template's last block.
      expect(english.endsWith('<PERSONA|summary.norange.nodescription.markdown|header="Player Character">')).toBe(true);
      expect(english).not.toContain('Write all choices in');
      // And the non-English arm is that same prompt plus the directive as its own final line. A rendered
      // block ends on a newline, so in play the directive sits one blank line after it.
      expect(render('French')).toBe(`${english}\nWrite all choices in French.`);
    });

    it('appends nothing to the stat prompt for any language', () => {
      // The parsing contract is "echo the exact name from the list", and the list is in the world's own
      // language — an English rider only invited the model to translate the names the parser matches on.
      for (const language of ['English', 'French', 'Japanese', 'pirate speak', '']) {
        expect(build('statUpdates', {}, {}, { language }).systemPrompt).toBe('STATS TURN-LOCATION');
      }
    });

    it('digests and diarizes from the context the turn began in', () => {
      // The digest and diary passes read the unscoped context, not the moved-to location's.
      expect(build('summary').systemPrompt).toBe('SUMMARY CURRENT-LOCATION');
      expect(build('diary', { subject: { name: 'Bram', entity: BRAM } }).systemPrompt).toBe('DIARY CURRENT-LOCATION');
      expect(build('statUpdates').systemPrompt).toBe('STATS TURN-LOCATION');
    });

    it('keeps authorial directions out of the digest and the clock', () => {
      const ooc = { effectiveAction: 'I wait. [make her leave]' };
      expect(build('summary', ooc).messages[0].content).toContain('Digest: I wait. |');
      expect(build('timePassed', ooc).messages[0].content).toContain('Time: I wait. |');
      // Choices and stats read the action as the player wrote it.
      expect(build('choices', ooc).messages[0].content).toContain('[make her leave]');
    });

    it('marks the turn-owned silent passes and attaches them to this turn', () => {
      for (const id of ['summary', 'timePassed', 'openingTime'] as const) {
        const request = build(id);
        expect([id, request.silent, request.attachTurnId]).toEqual([id, true, 'turn-1']);
      }
      const diary = build('diary', { subject: { name: 'Bram', entity: BRAM } });
      expect([diary.silent, diary.attachTurnId]).toEqual([true, 'turn-1']);
      // The player waits on these, so they are never silent.
      for (const id of ['narration', 'choices', 'statUpdates', 'director'] as const) {
        expect(build(id, { subject: { name: 'Bram' } }).silent).toBe(false);
      }
    });

    it('quiets the batched passes so they do not race over one status label', () => {
      // Dispatched together, choices/stats/location run quiet and the batch shows one label; dispatched
      // one at a time, each names itself.
      for (const id of ['choices', 'statUpdates'] as const) {
        expect([id, build(id).quiet]).toEqual([id, true]);
        expect([id, build(id, {}, {}, { concurrentTurnRequests: false }).quiet]).toEqual([id, false]);
      }
      expect(build('locationSuggest', {}, {}, { locationAutoApply: false }).quiet).toBe(true);
      // The narration and the planning stages always own the label; the up-front router runs before any batch.
      for (const id of ['narration', 'director', 'storyboard', 'locationAuto'] as const) {
        expect([id, build(id).quiet]).toEqual([id, false]);
      }
    });

    it('pins the caps the passes ask for', () => {
      expect(build('discoverEntity', { subject: { name: 'Ferryman' } }).maxTokens).toBe(TURN_PASS_CAPS.discoverEntity);
      expect(build('summary').maxTokens).toBe(TURN_PASS_CAPS.summary);
      expect(build('timePassed').maxTokens).toBe(TURN_PASS_CAPS.timePassedSchema);
      expect(build('timePassed').textFallback?.maxTokens).toBe(TURN_PASS_CAPS.timePassed);
      expect(build('openingTime', {}, { isGameStarted: false }).maxTokens).toBe(TURN_PASS_CAPS.openingTime);
      expect(build('diary', { subject: { name: 'Bram' } }).maxTokens).toBe(TURN_PASS_CAPS.diary);
    });

    it('caps the choices at 256 tokens', () => {
      expect(build('choices').maxTokens).toBe(256);
    });

    it('sizes the stat cap from the world’s stat count', () => {
      expect(build('statUpdates', {}, {}, { statCount: 1 }).maxTokens).toBe(32);
      expect(build('statUpdates', {}, {}, { statCount: 6 }).maxTokens).toBe(112);
    });

    it('sizes the schema request’s cap from its stat count', () => {
      const stats = (n: number) => createStatRequest(Array.from({ length: n }, (_, i) => playerStat(`s${i}`, `Stat ${i}`)));
      expect(build('statUpdates', { statRequest: stats(1) }, {}, { statCount: 1 }).maxTokens).toBe(64);
      expect(build('statUpdates', { statRequest: stats(6) }, {}, { statCount: 6 }).maxTokens).toBe(224);
    });

    it('sizes the location cap from the longest destination name', () => {
      for (const id of ['locationAuto', 'locationSuggest'] as const) {
        // 'Pier' estimates to 1 token; the long name is 44 characters, so 11.
        expect([id, build(id, { destinations: ['Pier'] }).maxTokens]).toEqual([id, 9]);
        expect([id, build(id, { destinations: ['Pier', 'The Drowned Chapel Beyond The Southern Marsh'] }).maxTokens])
          .toEqual([id, 19]);
      }
    });
  });

  describe('parsing', () => {
    it('reads each pass’s answer into the value the turn commits', () => {
      expect(pass('choices').parseResponse('Wait\nLeave', material())).toEqual(['Wait', 'Leave']);
      expect(pass('statUpdates').parseResponse('Health: -5', material())).toEqual({ values: { health: -5 }, maxes: {} });
      expect(pass('summary').parseResponse('  a digest  ', material())).toBe('a digest');
      expect(pass('diary').parseResponse('  I waited.  ', material())).toBe('I waited.');
      expect(pass('director').parseResponse('Scene: dusk\nCast:\n- Bram', material())).toEqual({
        scene: 'dusk',
        cast: [{ name: 'Bram', stance: undefined }],
      });
    });

    it('never lets an unreadable clock reply pass as a measurement', () => {
      expect(pass('timePassed').parseResponse('who knows', material())).toBeNull();
      expect(pass('openingTime').parseResponse('somewhen', material())).toBeNull();
    });

    it('skips the storyboard when the director cast nobody — there is nothing to reconcile', () => {
      expect(pass('storyboard').isReady?.(material({ npcCastSize: 0 }))).toBe(false);
      expect(pass('storyboard').isReady?.(material())).toBe(true);
      // Every other pass but the stat pick, the stat request, the Inventory and Skill passes, the narrated move and the entity
      // location requests is ready the moment it is due.
      const gated = ['storyboard', 'statPick', 'statUpdates', 'inventory', 'skillUses', 'narratedMove', 'entityLocationAuto', 'entityLocationSuggest'];
      for (const record of TURN_PASSES) {
        if (!gated.includes(record.id)) expect([record.id, record.isReady]).toEqual([record.id, undefined]);
      }
    });

    it('hands the free-text passes through untouched — the turn reads them whole', () => {
      for (const id of ['narration', 'character', 'storyboard'] as const) {
        expect(pass(id).parseResponse('  raw text  ', material())).toBe('  raw text  ');
      }
      expect(pass('locationSuggest').parseResponse('The Sedge Road', material())).toBe('The Sedge Road');
      expect(pass('thinking').parseResponse('Cast:\n- Bram', material())).toEqual({
        scene: '',
        cast: [{ name: 'Bram', stance: undefined }],
      });
    });

    it('strips the discovery labels back off the description', () => {
      const cleaned = pass('discoverEntity').parseResponse(
        'Character name: Ferryman\nA weathered man of few words.\n\nWhat the story has shown of them since:\nHe rowed.',
        material({ subject: { name: 'Ferryman' } }),
      );
      expect(cleaned).toBe('A weathered man of few words.');
    });
  });

  describe('the character note', () => {
    const ferryman = { name: 'Ferryman' };

    it('renders the note prompt against the turn context', () => {
      expect(build('discoverEntity', { subject: ferryman }).systemPrompt).toBe('DISCOVER TURN-LOCATION');
    });

    it('sends the name and the passage they first appeared in on a first note', () => {
      expect(lastMessage('discoverEntity', { subject: ferryman })).toBe(
        'Note: Ferryman\n\nThe passage they first appeared in:\nThe notices are damp and half-illegible.',
      );
    });

    it('adds what the story has shown of them since on a rewrite', () => {
      const later = { subject: { ...ferryman, laterMaterial: ['He rowed them over.', 'He said nothing.'] } };
      expect(lastMessage('discoverEntity', later)).toBe(
        'Note: Ferryman\n\nThe passage they first appeared in:\nThe notices are damp and half-illegible.\n\n' +
        'What the story has shown of them since:\nHe rowed them over.\n\nHe said nothing.',
      );
    });

    it('sends a rewrite with nothing later exactly as a first note', () => {
      const rewrite = lastMessage('discoverEntity', { subject: { ...ferryman, laterMaterial: [] } });
      expect(rewrite).toBe(lastMessage('discoverEntity', { subject: ferryman }));
    });

    it('sends a rewrite with no first passage as the present sections alone', () => {
      const rewrite = lastMessage('discoverEntity', { narration: '', subject: { ...ferryman, laterMaterial: [] } });
      expect(rewrite).toBe('Note: Ferryman');
    });

    it('sends no leading blank lines when a template opens on an empty block', () => {
      const opensOnBlock = { prompts: { ...TEST_PROMPTS, discoverEntityUser: '<FIRST PASSAGE>\n\n<LATER MATERIAL>' } };
      const message = lastMessage('discoverEntity', { narration: '', subject: { name: ' Ferryman ', laterMaterial: ['He rowed.'] } }, opensOnBlock);
      expect(message).toBe('What the story has shown of them since:\nHe rowed.');
    });

    it('drops the passage section when that turn is gone', () => {
      const orphan = { narration: '', subject: { ...ferryman, laterMaterial: ['He rowed.'] } };
      const message = lastMessage('discoverEntity', orphan);
      expect(message).toBe('Note: Ferryman\n\nWhat the story has shown of them since:\nHe rowed.');
    });
  });

  it('gives every planned pass a record with both ends', () => {
    const plan = planTurn(input());
    for (const record of plan.passes) {
      expect(typeof record.buildRequest).toBe('function');
      expect(typeof record.parseResponse).toBe('function');
      expect(record.type.length).toBeGreaterThan(0);
    }
  });
});

describe('the narration request anatomy', () => {
  const HISTORY: ChatMessage[] = [
    { role: 'user', content: 'a1' },
    { role: 'assistant', content: 'g1' },
  ];
  const HISTORY_RUNS = [
    [{ start: 0, end: 2, contextLabel: 'past-action' as const }],
    [{ start: 0, end: 2, contextLabel: 'past-narration' as const }],
  ];
  const withHistory = { trimmedHistory: HISTORY, historyRuns: HISTORY_RUNS };
  const anatomyOf = (over: Partial<TurnMaterial> = {}, settings: Partial<TurnSettings> = {}, planOver: Partial<TurnPlanInput> = {}) =>
    build('narration', { ...withHistory, ...over }, planOver, settings).anatomy!;
  /** The final user turn's runs, paired with the text each one selects. A run a chip produced is named by
   *  its token; the rest by the editor they came from, or by what the app assembled. */
  const finalRuns = (over: Partial<TurnMaterial> = {}, settings: Partial<TurnSettings> = {}, planOver: Partial<TurnPlanInput> = {}) => {
    const request = build('narration', { ...withHistory, ...over }, planOver, settings);
    const content = request.messages[request.messages.length - 1].content;
    const runs = request.anatomy!.messages[request.anatomy!.messages.length - 1];
    return runs.map((r) => [r.chip ?? r.source ?? r.contextLabel, content.slice(r.start, r.end)]);
  };

  it('sends byte-identical messages whether or not the caller supplied a sidecar', () => {
    const labeled = build('narration', withHistory, {}, { thinkingMode: 'off' });
    const unlabeled = build('narration', { trimmedHistory: HISTORY, historyRuns: [] }, {}, { thinkingMode: 'off' });
    expect(labeled.messages).toEqual(unlabeled.messages);
    expect(labeled.systemPrompt).toBe(unlabeled.systemPrompt);
  });

  it('lines the sidecar up with the messages it sends, tiling each one', () => {
    const request = build('narration', withHistory, {}, { thinkingMode: 'off' });
    const anatomy = request.anatomy!;
    expect(anatomy.messages).toHaveLength(request.messages.length);
    request.messages.forEach((m, i) => expect(runsTile(m.content, anatomy.messages[i])).toBe(true));
  });

  it('carries the caller assembled system-prompt runs through untouched', () => {
    const runs = [{ start: 0, end: 8, source: 'system-template' as const }];
    expect(anatomyOf({ narrationSystemPromptRuns: runs }).system).toEqual(runs);
  });

  it('carries the history runs through in order, ahead of this turn own', () => {
    expect(anatomyOf().messages.slice(0, 2)).toEqual(HISTORY_RUNS);
  });

  it('leaves history unlabeled — never misaligned — when the caller built no sidecar', () => {
    const anatomy = anatomyOf({ historyRuns: [] });
    expect(anatomy.messages.slice(0, 2)).toEqual([[], []]);
    expect(anatomy.messages[2].length).toBeGreaterThan(0);
  });

  it('splits the user template from the action chip the player typed into', () => {
    expect(finalRuns({}, { thinkingMode: 'off' })).toEqual([
      ['user-template', 'Player: '],
      ['<PLAYER ACTION>', 'I read the notices.'],
    ]);
  });

  it('marks the direction rider on a bracketed turn, and leaves no trace without brackets', () => {
    const bracket = { action: 'I wait. [make her leave]' };
    expect(finalRuns(bracket, { thinkingMode: 'off' })).toEqual([
      ['user-template', 'Player: '],
      ['<PLAYER ACTION>', 'I wait. [make her leave]\n\n'],
      ['direction', 'OOC RIDER'],
    ]);
    expect(finalRuns({}, { thinkingMode: 'off' }).some(([label]) => label === 'direction')).toBe(false);
    // Thinking on: no user template and no rider, so the action stands alone as context.
    expect(finalRuns(bracket, { thinkingMode: 'staged' })).toEqual([['action', 'I wait. [make her leave]']]);
  });

  it('marks the plan messages as their own editors, and names the message behind each chip', () => {
    expect(finalRuns({}, { thinkingMode: 'inline' }).at(-1)).toEqual(['inline-plan', 'PLAN INLINE']);
    expect(finalRuns({ turnPlan: 'Scene: dusk.' }, { thinkingMode: 'staged' }).at(-1)).toEqual(['<TURN PLAN>', 'TURN PLAN\nScene: dusk.']);
    for (const thinkingMode of MODES) {
      const runs = build('narration', { ...withHistory, ...FULL }, { toldActions: TOLD }, { thinkingMode }).anatomy!.messages.at(-1)!;
      // Every chip run names the message that holds it, which is where its click goes.
      expect(runs.filter((r) => r.chip && !r.source)).toEqual([]);
    }
  });
});

describe('the messages after the action, as the author writes them', () => {
  /** What `over` sends when the turn has data for every message. */
  const sent = (thinkingMode: TurnSettings['thinkingMode'], over: Partial<TurnPrompts> = {}) => lastMessage(
    'narration', FULL, { toldActions: TOLD, prompts: { ...TEST_PROMPTS, ...over } }, { thinkingMode },
  );
  const SKILLS = skillsBlock(FULL.skillOutcomes!);
  const PLANNED = ['precall', 'staged'] as const;

  it('follow in their fixed order', () => {
    expect(sent('off')).toBe(
      `Player: I wait. [it rains]\n\nOOC RIDER\n\nACTION LIST\n- Used Healing Potion\n\nEFFECTS\nChilled.\n\n${SKILLS}\n\nTURN PLAN\nBram waits.`,
    );
    expect(sent('inline')).toBe(`I wait. [it rains]\n\n${SKILLS}\n\nPLAN INLINE\n\nTURN PLAN\nBram waits.`);
    for (const mode of PLANNED) expect(sent(mode)).toBe(`I wait. [it rains]\n\n${SKILLS}\n\nTURN PLAN\nBram waits.`);
  });

  it.each([
    ['actionList', 'Healing Potion'], ['effects', 'Chilled.'], ['skills', SKILLS], ['inlinePlan', 'PLAN INLINE'], ['turnPlan', 'Bram waits.'],
  ] as const)('a cleared %s sends none of its text, and no gap, in every mode', (key, text) => {
    for (const mode of MODES) {
      for (const cleared of ['', ' \n']) {
        const message = sent(mode, { [key]: cleared });
        expect([mode, message.includes(text), /\n{3}|\s$/.test(message)]).toEqual([mode, false, false]);
      }
    }
  });

  it.each([
    ['skills', '<SKILLS>', SKILLS, MODES], ['turnPlan', '<TURN PLAN>', 'Bram waits.', PLANNED],
  ] as const)('the %s chip in the user message sends that message and its data once in each mode', (key, chip, text, modes) => {
    for (const mode of modes) {
      const message = sent(mode, { [key]: '', narrationUser: `Player: <PLAYER ACTION>\n\n${chip}` });
      expect(message.startsWith(`Player: I wait. [it rains]\n\n${text}`)).toBe(true);
      expect(message.split(text)).toHaveLength(2);
    }
  });

  it.each(MODES)('the message skips named for %s are the messages its request lacks', (mode) => {
    const message = sent(mode);
    const marks = { user: 'Player: ', direction: 'OOC RIDER', 'action-list': 'ACTION LIST', effects: 'EFFECTS' };
    const texts = { user: TEST_PROMPTS.narrationUser, direction: TEST_PROMPTS.oocDirective, 'action-list': TEST_PROMPTS.actionList, effects: TEST_PROMPTS.effects };
    for (const key of Object.keys(marks) as SkippableMessage[]) {
      expect([key, modeSkipsMessage(mode, key, texts[key])]).toEqual([key, !message.includes(marks[key])]);
    }
  });

  it('sends nothing of a message whose chip has no data', () => {
    expect(lastMessage('narration', {}, { toldActions: [] }, { thinkingMode: 'off' })).toBe('Player: I read the notices.');
  });

  it('sends nothing of a message with text around its chip when the chip has no data', () => {
    const texts = { actionList: 'Since then: <LISTED ACTIONS>', effects: 'Held: <HELD EFFECTS>', skills: 'Skills: <SKILLS>', turnPlan: 'Plan: <TURN PLAN>' };
    const input = { toldActions: [], prompts: { ...TEST_PROMPTS, ...texts } };
    expect(lastMessage('narration', {}, input, { thinkingMode: 'off' })).toBe('Player: I read the notices.');
    expect(lastMessage('narration', {}, input, { thinkingMode: 'precall' })).toBe('I read the notices.');
  });
});

describe('the Skills block in a turn’s requests', () => {
  const row = (name: string, outcome: SkillOutcome) =>
    ({ skill: { id: name, name, description: '', target: 'one' as const, rows: [] }, name, description: '', reach: '', outcome });
  const skillOutcomes: SkillOutcomeTable = [
    { user: { kind: 'you' }, name: 'Player Character', rows: [row('Mend', { kind: 'rolled', hit: true })] },
    { user: { kind: 'entity', id: BRAM.id }, name: 'Bram', rows: [row('Haul', { kind: 'rolled', hit: false })] },
  ];
  const subject = { subject: { name: 'Bram', entity: BRAM } };
  const skillRun = (id: TurnPassId, over: Partial<TurnMaterial> = {}, settings: Partial<TurnSettings> = {}) => {
    const request = build(id, { skillOutcomes, ...subject, ...over }, {}, settings);
    const content = request.messages.at(-1)!.content;
    const runs = request.anatomy!.messages.at(-1)!;
    expect(runsTile(content, runs)).toBe(true);
    const labeled = runs.filter((r) => r.contextLabel === 'skills' && r.end > r.start).map((r) => content.slice(r.start, r.end).trim());
    return { content, labeled };
  };

  it.each(['off', 'inline', 'precall', 'staged'] as const)('rides the narration’s final user message in the %s mode, before what that mode adds', (thinkingMode) => {
    const turnPlan = thinkingMode === 'precall' || thinkingMode === 'staged' ? 'Bram waits.' : '';
    const { content, labeled } = skillRun('narration', { turnPlan }, { thinkingMode });
    expect(labeled).toEqual([skillsBlock(skillOutcomes)]);
    const directive = thinkingMode === 'inline' ? '\n\nPLAN INLINE' : turnPlan && `\n\nTURN PLAN\n${turnPlan}`;
    expect(content.endsWith(`${labeled[0]}${directive}`)).toBe(true);
  });

  it('follows a custom narration prompt that never mentions it', () => {
    const request = build('narration', { skillOutcomes, narrationSystemPrompt: 'Tell it in rhyme.' }, { prompts: { ...TEST_PROMPTS, narrationUser: 'They try this: <PLAYER ACTION>' } }, { thinkingMode: 'off' });
    expect(request.messages.at(-1)!.content).toMatch(/^They try this: /);
    expect(request.messages.at(-1)!.content.endsWith(`\n\n${skillsBlock(skillOutcomes)}`)).toBe(true);
  });

  it('reaches the planner, the director and the storyboard whole', () => {
    for (const id of ['thinking', 'director'] as const) expect(skillRun(id).labeled).toEqual([skillsBlock(skillOutcomes)]);
    // The storyboard also learns that a failed Skill overrides what the characters planned around.
    expect(skillRun('storyboard').labeled).toEqual([storyboardSkillsBlock(skillOutcomes)]);
    expect(storyboardSkillsBlock(skillOutcomes).startsWith(`${skillsBlock(skillOutcomes)}\n`)).toBe(true);
    expect(storyboardSkillsBlock([])).toBe('');
    expect(skillRun('storyboard').content).toMatch(/Reconcile these into the turn plan now\.$/);
  });

  it('gives each character call its own Skills alone, ahead of the ask', () => {
    const { content, labeled } = skillRun('character');
    expect(labeled).toEqual([ownSkillsBlock(skillOutcomes, BRAM.id)]);
    expect(labeled[0]).not.toContain('Mend');
    expect(content).toMatch(/state in the first person what I want and what I do now\.$/);
    // A cast member with no entity record holds no Skill.
    expect(skillRun('character', { subject: { name: 'A drifter' } }).labeled).toEqual([]);
  });

  it('leaves every request as it was when nobody present has a Skill', () => {
    for (const id of ['narration', 'thinking', 'director', 'character', 'storyboard'] as const) {
      expect(build(id, { skillOutcomes: [], ...subject })).toEqual(build(id, subject));
    }
  });
});

describe('the planning and Diary messages, as the author writes them', () => {
  const FIELDS = [
    ['thinking', 'thinkingUser'], ['character', 'characterUser'], ['storyboard', 'storyboardUser'], ['diary', 'diaryUser'],
  ] as const;
  const [player] = FULL.skillOutcomes!;
  const skillOutcomes: SkillOutcomeTable = [player, { ...player, user: { kind: 'entity', id: BRAM.id }, name: 'Bram' }];
  const full: Partial<TurnMaterial> = {
    plannerRecap: 'Older turns, condensed.', skillOutcomes,
    subject: { name: 'Bram', entity: BRAM, stance: 'at the rail', stats: '- **Trust:** 9/10\n', diary: ['I kept quiet.', 'I spoke.'] },
  };
  /** Every chip the message offers, each between the author's own marks. */
  const marked = (kind: 'thinking' | 'character' | 'storyboard' | 'diary') =>
    PROMPT_KIND_USER_VARIABLES[kind]!.map(({ token }, i) => `[${i}:${token}]`).join(' ');

  it.each(FIELDS)('an edited %s message goes out as written, with every chip it offers filled in', (id, field) => {
    const template = `Mine first.\n${marked(id)}\nMine last.`;
    const message = lastMessage(id, full, { prompts: { ...TEST_PROMPTS, [field]: template } });
    expect(message.startsWith('Mine first.\n[0:')).toBe(true);
    expect(message.endsWith(']\nMine last.')).toBe(true);
    // No chip is sent as its raw tag, and none is blank on a turn with data for all of them.
    expect(message).not.toMatch(/<[A-Z ]+>/);
    expect(message).not.toMatch(/\[\d+:\]/);
  });

  it('a blank message sends nothing of the shipped one', () => {
    for (const [id, field] of FIELDS) {
      expect(lastMessage(id, full, { prompts: { ...TEST_PROMPTS, [field]: '' } })).toBe('');
    }
  });

  it.each([
    ['thinking', 'thinkingUser', ['<STORY RECAP>', '<LAST NARRATION>', '<SKILLS>']],
    ['character', 'characterUser', ['<CHARACTER STATS>', '<CHARACTER DIARY>', '<LAST NARRATION>', '<CHARACTER STANCE>', '<DIRECTOR SCENE>', '<SKILLS>']],
    ['storyboard', 'storyboardUser', ['<LAST NARRATION>', '<DIRECTOR SCENE>', '<OTHERS PRESENT>', '<SKILLS>']],
  ] as const)('a chip with no data takes its Prepend and Append with it (%s)', (id, field, chips) => {
    const bare = { plannerRecap: '', lastStory: '', directorScene: '', intents: [], overflow: [], skillOutcomes: [], subject: { name: 'A drifter' } };
    const template = `Mine.${chips.map((base) => joinToken({ base, pre: ' before ', post: ' after' })).join('')}`;
    const prompts = { ...TEST_PROMPTS, [field]: template };
    expect(lastMessage(id, bare, { prompts })).toBe('Mine.');
    expect(lastMessage(id, full, { prompts }).split(' before ')).toHaveLength(chips.length + 1);
  });
});

describe('every pass request anatomy', () => {
  /** Which sources each pass's own assembly is expected to name. The narration's system prompt is handed
   *  to it already assembled, so it names nothing there. */
  const SOURCES: Record<string, { system: boolean; user: boolean }> = {
    locationAuto: { system: true, user: true },
    locationSuggest: { system: true, user: true },
    entityLocationAuto: { system: true, user: true },
    entityLocationSuggest: { system: true, user: true },
    thinking: { system: true, user: true },
    director: { system: true, user: true },
    character: { system: true, user: true },
    storyboard: { system: true, user: true },
    narration: { system: false, user: true },
    choices: { system: true, user: true },
    statUpdates: { system: true, user: true },
    summary: { system: true, user: true },
    timePassed: { system: true, user: true },
    openingTime: { system: true, user: true },
    diary: { system: true, user: true },
    discoverEntity: { system: true, user: true },
    inventory: { system: true, user: true },
  };
  const LABELED = Object.keys(SOURCES) as TurnPassId[];
  const bram = { name: 'Bram', entity: BRAM, stance: 'at the rail', moveClock: 0 };
  const subject = { subject: bram, subjects: { entityLocationAuto: [bram], entityLocationSuggest: [bram] } };
  const anatomyOf = (id: TurnPassId) => build(id, subject, {}, { thinkingMode: 'off' });

  it.each(LABELED)('tiles what it assembles itself, and lines the rest up by index (%s)', (id) => {
    const request = anatomyOf(id);
    const anatomy = request.anatomy!;
    // The narration is handed its system prompt and its history already assembled, so those carry the
    // caller's runs (none here) rather than any this pass built — covered by the narration suite below.
    if (SOURCES[id].system) expect(runsTile(request.systemPrompt, anatomy.system)).toBe(true);
    expect(anatomy.messages).toHaveLength(request.messages.length);
    const own = id === 'narration' ? [request.messages.length - 1] : request.messages.map((_, i) => i);
    own.forEach((i) => expect(runsTile(request.messages[i].content, anatomy.messages[i])).toBe(true));
  });

  it.each(LABELED)('names the editor that owns each authored run (%s)', (id) => {
    const anatomy = anatomyOf(id).anatomy!;
    const sources = (runs: { source?: string }[]) => new Set(runs.map((r) => r.source).filter(Boolean));
    expect(sources(anatomy.system)).toEqual(SOURCES[id].system ? new Set(['system-template']) : new Set());
    const message = sources(anatomy.messages[anatomy.messages.length - 1]);
    expect(message.has('user-template')).toBe(SOURCES[id].user);
    // A user message never carries the System Prompt editor's text, and vice versa.
    expect(message.has('system-template')).toBe(false);
  });


  it('points the two chips a user message carries at different things', () => {
    const request = build('choices');
    const runs = request.anatomy!.messages[0];
    const content = request.messages[0].content;
    expect(runs.map((r) => [r.chip ?? r.source, content.slice(r.start, r.end)])).toEqual([
      ['user-template', 'Choices: '],
      ['<PLAYER ACTION>', 'I read the notices.'],
      ['user-template', ' | '],
      ['<NARRATION>', 'The notices are damp and half-illegible.'],
    ]);
    // Those two also name what wrote them, so the anatomy can lead back to the prompt behind each.
    expect(runs.map((r) => r.contextLabel)).toEqual([undefined, 'action', undefined, 'narration']);
  });

  it('names the director’s narration as the past — nothing has been written this turn yet', () => {
    const runs = build('director', { skillOutcomes: FULL.skillOutcomes }).anatomy!.messages[0];
    expect(runs.map((r) => r.contextLabel).filter(Boolean)).toEqual(['past-narration', 'action', 'skills']);
  });

  it('splits the planner’s message into the author’s words and the chips, each with its Prepend', () => {
    const thinkingUser = '<STORY RECAP|post="\n\n"><LAST NARRATION|pre="Before:\n"|post="\n\n">Next: <PLAYER ACTION>\n\nPlan it.';
    const request = build('thinking', { plannerRecap: 'Older turns, condensed.' }, { prompts: { ...TEST_PROMPTS, thinkingUser } });
    const content = request.messages[0].content;
    const runs = request.anatomy!.messages[0].filter((r) => r.end > r.start);
    expect(runs.map((r) => [r.chip ?? r.source, r.contextLabel, content.slice(r.start, r.end)])).toEqual([
      ['<STORY RECAP>', 'condensed', 'Older turns, condensed.\n\n'],
      ['<LAST NARRATION>', 'past-narration', 'Before:\nThe dock is damp.\n\n'],
      ['user-template', undefined, 'Next: '],
      ['<PLAYER ACTION>', 'action', 'I read the notices.'],
      ['user-template', undefined, '\n\nPlan it.'],
    ]);
  });

  it('clamps the choices system runs to the trim its language chip leaves behind', () => {
    const request = build('choices', {}, {}, { language: 'English' });
    expect(request.systemPrompt.endsWith(' ')).toBe(false);
    expect(runsTile(request.systemPrompt, request.anatomy!.system)).toBe(true);
  });
});

describe('the scene-tag pass', () => {
  const tagMaterial = (over: Partial<TurnMaterial> = {}) => material({ narration: 'She turns the pole over once.', ...over });
  const buildTags = (over: Partial<TurnMaterial> = {}) => sceneTagsPass.buildRequest(input(), tagMaterial(over));

  it('is not dispatched by the turn runner — the scene-image flow drives it', () => {
    expect(TURN_PASSES.some((p) => p.id === 'sceneTags')).toBe(false);
  });

  it('builds the request the inline call site did, from the turn context and who is in frame', () => {
    const request = buildTags({ sceneCast: ['Bram', 'Odette'] });
    expect(request.systemPrompt).toBe(renderPromptTemplate(TEST_PROMPTS.sceneTags, tagMaterial().ctx));
    expect(request.messages).toEqual([{
      role: 'user',
      content: renderPromptTemplate(TEST_PROMPTS.sceneTagsUser, {
        '<NARRATION>': 'She turns the pole over once.',
        '<IN FRAME>': 'Bram, Odette',
      }),
    }]);
    expect(request.maxTokens).toBe(TURN_PASS_CAPS.sceneTags);
    expect(request.silent).toBe(true);
    expect(request.attachTurnId).toBe('turn-1');
  });

  it('says an empty scene outright when the turn put nobody in frame', () => {
    expect(buildTags({ sceneCast: [] }).messages[0].content).toContain(SCENE_TAGS_EMPTY_CAST);
  });

  it('names its own runs: the template, the narration, and who is in frame', () => {
    const request = buildTags({ sceneCast: ['Bram'] });
    const content = request.messages[0].content;
    expect(request.anatomy!.messages[0].map((r) => [r.chip ?? r.source, content.slice(r.start, r.end)])).toEqual([
      ['user-template', 'Draw: '],
      ['<NARRATION>', 'She turns the pole over once.'],
      ['user-template', ' | In frame: '],
      ['<IN FRAME>', 'Bram'],
    ]);
    expect(request.anatomy!.messages[0].map((r) => r.contextLabel))
      .toEqual([undefined, 'narration', undefined, 'scene-cast']);
    expect(runsTile(request.systemPrompt, request.anatomy!.system)).toBe(true);
  });
});

describe('the item description pass', () => {
  const itemMaterial = (over: Partial<TurnMaterial> = {}) =>
    material({ narration: ' You lift the lantern. \n', subject: { name: 'Brass Lantern' }, ...over });
  const prompts = { ...TEST_PROMPTS, itemDescription: 'DESCRIBE <WORLD DESCRIPTION>', itemDescriptionUser: 'Item <ITEM>. Passage: <NARRATION>' };

  it('is not dispatched by the turn runner, because the background queue drives it', () => {
    expect(TURN_PASSES.some((p) => p.id === 'itemDescription')).toBe(false);
  });

  it('fills both prompts and runs unseen on the turn that added the item', () => {
    const request = itemDescriptionPass.buildRequest(input({ prompts }), itemMaterial());
    expect(request).toMatchObject({ type: 'itemDescription', silent: true, attachTurnId: 'turn-1', maxTokens: 80 });
    expect(request.systemPrompt).toBe('DESCRIBE TURN-LOCATION');
    const content = request.messages[0].content as string;
    expect(content).toBe('Item Brass Lantern. Passage: You lift the lantern.');
    expect(request.anatomy!.messages[0].map((r) => [r.chip ?? r.source, content.slice(r.start, r.end)])).toEqual([
      ['user-template', 'Item '],
      ['<ITEM>', 'Brass Lantern'],
      ['user-template', '. Passage: '],
      ['<NARRATION>', 'You lift the lantern.'],
    ]);
  });

  it.each(BUILTIN_PRESETS)('sends the same text from the built-in $name preset', ({ style }) => {
    const { itemDescriptionPrompt, itemDescriptionUserPrompt } = buildStyledValues(PROMPT_TEXT_DEFAULTS, style);
    const request = itemDescriptionPass.buildRequest(
      input({ prompts: { ...TEST_PROMPTS, itemDescription: itemDescriptionPrompt, itemDescriptionUser: itemDescriptionUserPrompt } }), itemMaterial());
    expect(request.systemPrompt).toMatch(/^You describe one item from an interactive story\..*Write only that sentence\.$/);
    expect(request.messages[0].content).toBe('## Passage\nYou lift the lantern.\n\n## Item\nBrass Lantern');
  });

  it('is off only when its system prompt is empty', () => {
    const due = (itemDescription: string) => itemDescriptionPass.isDue(input({ prompts: { ...prompts, itemDescription } }));
    expect([due(''), due(' '), due('Describe.')]).toEqual([false, true, true]);
  });

  it('reads the reply as the named item’s description', () => {
    expect(itemDescriptionPass.parseResponse('**Brass Lantern:** A dented lamp.\nMore.', itemMaterial())).toBe('A dented lamp.');
  });
});

describe('Strip Links And Images at the request', () => {
  const diary = ['I saw the [gate](https://a.test/g) ![crest](https://a.test/c.png) today.', 'Nothing to report.'];
  const STRIPPED = '- I saw the gate today.\n- Nothing to report.';
  const subject = { name: 'Bram', entity: BRAM, diary };

  it("sends a character's diary entries as plain text, and as written with the rule off", () => {
    expect(build('character', { subject }, {}, { stripLinksAndImages: true }).messages[0].content).toContain(STRIPPED);
    expect(build('character', { subject }, {}, { stripLinksAndImages: true }).messages[0].content).not.toContain('](');
    expect(build('character', { subject }, {}, { stripLinksAndImages: false }).messages[0].content)
      .toContain('- I saw the [gate](https://a.test/g) ![crest](https://a.test/c.png) today.');
  });

  it('sends the character note its first passage and later material as plain text, and as written with the rule off', () => {
    const subject = {
      name: 'Bram',
      laterMaterial: ['Bram showed [the gate](https://a.test/g).', 'Bram wrote ![sigil](https://a.test/s.png) it down.'],
    };
    const passage = 'Bram stood by the [ferry](https://a.test/f) ![crest](https://a.test/c.png).';
    const note = (stripLinksAndImages: boolean) =>
      build('discoverEntity', { subject, narration: passage }, {}, { stripLinksAndImages }).messages[0].content;
    expect(note(true)).toContain('Bram stood by the ferry.');
    expect(note(true)).toContain('Bram showed the gate.\n\nBram wrote it down.');
    expect(note(true)).not.toContain('](');
    expect(note(false)).toContain('[ferry](https://a.test/f) ![crest](https://a.test/c.png)');
    expect(note(false)).toContain('[the gate](https://a.test/g)');
  });

  it('leaves the player action and the authored character text as written', () => {
    const action = 'I open [the book](https://a.test/book).';
    const entity = { ...BRAM, aiSummary: 'Sells [maps](https://a.test/maps).' } as Entity;
    const content = build('character', { subject: { ...subject, entity }, action, effectiveAction: action }, {}, { stripLinksAndImages: true }).messages[0].content;
    expect(content).toContain(action);
    expect(content).toContain('Sells [maps](https://a.test/maps).');
  });
});

describe('the Inventory pass', () => {
  const due = { inventoryDue: true };

  const inventoryPrompts = { inventory: placeLockedChips({ inventoryPrompt: TEST_PROMPTS.inventory }).inventoryPrompt };

  it('is due only in a world with items or Item Instances (Q37)', () => {
    expect(planTurn(input()).passes.map((p) => p.id)).not.toContain('inventory');
    expect(planTurn(input({}, due)).passes.map((p) => p.id)).toContain('inventory');
  });

  it('runs in the post-narration batch beside the stat pass', () => {
    const record = pass('inventory');
    expect(record.stage).toBe('postNarration');
    expect(record.companion).toBeFalsy();
  });

  it('sends the schema request, with the text request and its line format as the fallback', () => {
    const request = build('inventory', {}, {}, due);
    expect(request.type).toBe('inventory');
    expect(request.responseSchema).toEqual(inventoryPassSchema());
    expect(request.systemPrompt).toBe('ITEMS TURN-LOCATION');
    const user = 'Items: I read the notices. | The notices are damp and half-illegible.';
    expect(request.messages[0].content).toBe(`${user}\n\n${INVENTORY_JSON_FORMAT}`);
    expect(runsTile(request.messages[0].content, request.anatomy!.messages[0])).toBe(true);
    expect(request.textFallback?.systemPrompt).toBe(request.systemPrompt);
    expect(request.textFallback?.messages[0].content).toBe(`${user}\n\n${INVENTORY_TEXT_FORMAT}`);
    expect(request.maxTokens).toBe(TURN_PASS_CAPS.inventory);
    const fallback = request.textFallback!;
    expect(runsTile(fallback.messages[0].content, fallback.anatomy!.messages[0])).toBe(true);
  });

  it('sends the text request alone for an endpoint that refused the schema', () => {
    const request = build('inventory', {}, {}, { ...due, inventoryTextPass: true });
    expect(request).not.toHaveProperty('responseSchema');
    expect(request).not.toHaveProperty('textFallback');
    expect(request.messages[0].content.endsWith(INVENTORY_TEXT_FORMAT)).toBe(true);
  });

  it('names the world\'s slots in the schema request when items can be worn, and leaves the text request alone (Q2)', () => {
    const prompts = { ...TEST_PROMPTS, ...inventoryPrompts };
    const request = build('inventory', {}, { prompts }, { ...due, inventorySlots: ['Head', ' Main Hand ', 'Head', ''] });
    const content = request.messages[0].content as string;
    expect(request.responseSchema).toEqual(inventoryPassSchema(['Head', 'Main Hand']));
    expect(request.systemPrompt).toContain('slots: Head, Main Hand.');
    expect(content).toContain('slots: Head, Main Hand.');
    expect(content).toContain('fits_slot');
    expect(content.endsWith('Reply with an empty operations list when no item or money changed.')).toBe(true);
    expect(runsTile(request.systemPrompt, request.anatomy!.system)).toBe(true);
    expect(runsTile(content, request.anatomy!.messages[0])).toBe(true);
    expect(request.maxTokens).toBe(TURN_PASS_CAPS.inventorySlots);
    const slotless = build('inventory', {}, { prompts }, due);
    expect(request.textFallback).toEqual(slotless.textFallback);
    expect(slotless.maxTokens).toBe(TURN_PASS_CAPS.inventory);
    for (const sent of [slotless, slotless.textFallback!]) expect(sent.systemPrompt).toBe('ITEMS TURN-LOCATION');
    expect(build('inventory', {}, { prompts }, { ...due, inventoryTextPass: true, inventorySlots: ['Head'] }))
      .toEqual(build('inventory', {}, { prompts }, { ...due, inventoryTextPass: true }));
  });

  it('sends an edited slot note with the names filled in where the author put it', () => {
    const prompts = { ...TEST_PROMPTS, inventory: 'FIRST<EQUIPMENT SLOTS|pre="\n\nWear: "|post=" only.">\nLAST' };
    expect(build('inventory', {}, { prompts }, { ...due, inventorySlots: ['Head', 'Feet'] }).systemPrompt).toBe('FIRST\n\nWear: Head, Feet only.\nLAST');
    expect(build('inventory', {}, { prompts }, due).systemPrompt).toBe('FIRST\nLAST');
  });
});

describe('the stat pass and money (Q9, Q27)', () => {
  const CREDITS: Currency = { id: 'credits', name: 'Credits', backing: { kind: 'stat', statId: 'funds' } };
  const omits = (over: Partial<TurnPlanInput>, settings: Partial<TurnSettings>) => [...statPassOmits(input(over, settings), [CREDITS])];

  it('omits a backing stat while the Inventory pass is due', () => {
    expect(omits({}, { inventoryDue: true })).toEqual(['funds']);
  });

  it('keeps it when the Inventory pass is not due, by world or by a blank prompt', () => {
    expect(omits({}, { inventoryDue: false })).toEqual([]);
    expect(omits({ prompts: { ...TEST_PROMPTS, inventory: '' } }, { inventoryDue: true })).toEqual([]);
  });

  it('leaves it out for every owner of a request, and other stats stay', () => {
    const owner = (id: string) => ({ id, name: id, stats: [playerStat('funds', 'Funds'), playerStat('vigor', 'Vigor')] });
    const request = createStatRequest([playerStat('funds', 'Funds'), playerStat('health', 'Health')], {
      persona: owner('hero'), played: [owner('twin')], entities: [owner('mara')], omit: new Set(['funds']),
    });
    expect(request.targets.map((target) => target.id).sort()).toEqual(['health', 'vigor', 'vigor', 'vigor']);
    expect(JSON.stringify(statRequestSchema(request))).not.toContain('Funds');
  });

  it('asks nothing when the backing stat is the only stat', () => {
    const request = createStatRequest([playerStat('funds', 'Funds')], { omit: new Set(['funds']) });
    expect(pass('statUpdates').isReady?.(material({ statRequest: request }))).toBe(false);
  });
});

describe('the effects chips', () => {
  const HELD = [{ holder: 'Albus', skill: 'Lay On Hands', own: ['health'], reached: ['vigor'] }];
  const mara = { id: 'mara', name: 'Mara', stats: [playerStat('vigor', 'Vigor')] };
  const statRequest = createStatRequest([playerStat('health', 'Health')], { entities: [mara] });
  const data: Partial<TurnMaterial> = { statRequest, statItemNames: ['Healing Potion', 'Kelp Tonic'], skillStats: HELD };
  const due: Partial<TurnSettings> = { statCount: 1, inventoryDue: true };
  const placed = placeLockedChips({ statPickPrompt: 'PICK', statUpdatesPrompt: 'STATS' });
  /** The three stat requests: the pick, the JSON request and its plain-text fallback. */
  const sent = (prompts: Partial<TurnPrompts>, over: Partial<TurnMaterial> = data, settings: Partial<TurnSettings> = due) => {
    const plan = input({ prompts: { ...TEST_PROMPTS, statPick: placed.statPickPrompt, statUpdates: placed.statUpdatesPrompt, ...prompts } }, settings);
    const updates = pass('statUpdates').buildRequest(plan, material(over));
    return { pick: pass('statPick').buildRequest(plan, material(over)), json: updates, text: updates.textFallback! };
  };

  it('name the items and each Skill in all three stat requests, in the order items, then Skills', () => {
    for (const request of Object.values(sent({}))) {
      expect(request.systemPrompt).toContain('used or consumed: Healing Potion, Kelp Tonic. The readings');
      expect(request.systemPrompt.indexOf('Kelp Tonic')).toBeLessThan(request.systemPrompt.indexOf("- Albus/Lay On Hands: Albus's Health"));
      expect(request.systemPrompt).not.toContain('<');
    }
  });

  it('list only the stats that each request asks about', () => {
    const { pick, json, text } = sent({});
    for (const request of [pick, json]) expect(request.systemPrompt.endsWith("- Albus/Lay On Hands: Albus's Health, its target's Vigor")).toBe(true);
    // The plain-text request asks about the global stats alone.
    expect(text.systemPrompt.endsWith("- Albus/Lay On Hands: Albus's Health")).toBe(true);
  });

  it('say how each reply leaves a counted stat out: a 0 in JSON, no line in a pick or a built-in text reply', () => {
    const { pick, json, text } = sent({ statText: statTextFor(builtinStatTextPrompts('markdown'), { worldPrompt: false }) });
    expect(json.systemPrompt).toContain('so it gets 0 here');
    for (const request of [pick, text]) expect(request.systemPrompt).toContain('so it stays off the list here');
  });

  it('send an edited note with the data filled in, and neither the note nor its blank line without data', () => {
    const edited = {
      statPick: 'FIRST<ITEM EFFECTS|pre="\n\nSkip "|post=".">\nLAST',
      statUpdates: 'FIRST<ITEM EFFECTS|pre="\n\nSkip "|post="."><SKILL EFFECTS|pre="\n\nCounted:\n">\nLAST',
    };
    const full = sent(edited);
    expect(full.pick.systemPrompt).toBe('FIRST\n\nSkip Healing Potion, Kelp Tonic.\nLAST');
    expect(full.text.systemPrompt).toBe("FIRST\n\nSkip Healing Potion, Kelp Tonic.\n\nCounted:\n- Albus/Lay On Hands: Albus's Health\nLAST");
    const empties: [Partial<TurnMaterial>, Partial<TurnSettings>][] = [
      [{ statRequest }, due], [{ statRequest, statItemNames: [], skillStats: [] }, due], [{ statRequest, statItemNames: data.statItemNames }, { statCount: 1 }],
    ];
    for (const [over, settings] of empties) {
      for (const request of Object.values(sent(edited, over, settings))) expect(request.systemPrompt).toBe('FIRST\nLAST');
    }
  });

  it('add no note to a world stat prompt without the chips', () => {
    const { json, text } = sent({ statUpdates: 'WORLD STATS', statText: statTextFor(builtinStatTextPrompts('markdown'), { worldPrompt: true }) });
    expect(json.systemPrompt).toBe('WORLD STATS');
    expect(text.systemPrompt).toBe('WORLD STATS');
  });

  it('show in the anatomy as chips, not as text the app adds', () => {
    for (const { systemPrompt, anatomy } of Object.values(sent({}))) {
      const runs = anatomy!.system;
      expect(runsTile(systemPrompt, runs)).toBe(true);
      expect(runs.flatMap(({ chip }) => (chip?.endsWith('EFFECTS>') ? [chip] : []))).toEqual(['<ITEM EFFECTS>', '<SKILL EFFECTS>']);
      expect(runs.filter(({ contextLabel }) => contextLabel)).toEqual([]);
    }
  });
});

describe('the clock pass request', () => {
  /** The chip run that closes `request`'s user message, and the text it covers. */
  const formatRun = (request: Pick<TurnPassRequest<ChatMessage>, 'messages' | 'anatomy'>) => {
    const content = request.messages[0].content;
    const runs = request.anatomy!.messages[0];
    expect(runsTile(content, runs)).toBe(true);
    const last = runs[runs.length - 1];
    return [last.chip, content.slice(last.start, last.end)];
  };

  it('asks for the schema, with the schema reply format as its own run after the user message', () => {
    const request = build('timePassed');
    expect(request.responseSchema).toEqual(clockReadingSchema());
    expect(formatRun(request)).toEqual(['<REPLY FORMAT>', CLOCK_SCHEMA_FORMAT]);
    expect(request.messages[0].content.startsWith('Time: I read the notices. | ')).toBe(true);
  });

  it('carries the text request as its fallback, with the text reply format as its own run', () => {
    const request = build('timePassed');
    const fallback = request.textFallback!;
    expect(fallback.systemPrompt).toBe(request.systemPrompt);
    expect(formatRun(fallback)).toEqual(['<REPLY FORMAT>', CLOCK_TEXT_FORMAT]);
    expect(fallback.messages[0].content.replace(CLOCK_TEXT_FORMAT, '')).toBe(request.messages[0].content.replace(CLOCK_SCHEMA_FORMAT, ''));
  });

  it('sends the text request alone for an endpoint that refused the schema', () => {
    const request = build('timePassed', {}, {}, { clockTextPass: true });
    expect(request).not.toHaveProperty('responseSchema');
    expect(request).not.toHaveProperty('textFallback');
    expect(request.maxTokens).toBe(TURN_PASS_CAPS.timePassed);
    expect(formatRun(request)).toEqual(['<REPLY FORMAT>', CLOCK_TEXT_FORMAT]);
  });

  it('keeps both reply formats under a clock prompt the player edited', () => {
    const request = build('timePassed', {}, { prompts: { ...TEST_PROMPTS, timePassedUser: 'How long? <NARRATION>\n\n<REPLY FORMAT>' } });
    expect(request.messages[0].content.startsWith('How long? ')).toBe(true);
    expect(request.messages[0].content.endsWith(CLOCK_SCHEMA_FORMAT)).toBe(true);
    expect(request.textFallback!.messages[0].content.endsWith(CLOCK_TEXT_FORMAT)).toBe(true);
  });
});

describe('the Reply Format chip', () => {
  const CHIP = '<REPLY FORMAT>';
  const albus = { name: 'Albus', entity: { id: 'e1', name: 'Albus', kind: 'unique', routines: oneRoutine([], 'anywhere') } as Entity, moves: ['stay', 'comeAlong'] as TurnPassSubject['moves'], moveClock: 0 };
  const scene: Partial<TurnMaterial> = {
    statRequest: createStatRequest([playerStat('health', 'Health')]),
    skillOutcomes: [],
    subjects: { entityLocationAuto: [albus], entityLocationSuggest: [albus] },
  };
  const plan: Partial<TurnPlanInput> = { weather: RAIN_WEATHER };
  type Field = Exclude<keyof TurnPrompts, 'statText'>;
  /** The pass, the text that holds its chip, and a line that only its reply format says, in JSON and in text. */
  const PROMPTS: [id: TurnPassId, field: Field, json: string, text?: string][] = [
    ['statPick', 'statPick', STAT_PICK_FORMAT],
    ['itemPick', 'itemPick', ITEM_PICK_FORMAT],
    ['inventory', 'inventoryUser', INVENTORY_JSON_FORMAT, INVENTORY_TEXT_FORMAT],
    ['skillUses', 'skillUsesUser', SKILL_JSON_FORMAT, SKILL_TEXT_FORMAT],
    ['timePassed', 'timePassedUser', CLOCK_SCHEMA_FORMAT, CLOCK_TEXT_FORMAT],
    ['weather', 'weatherUser', weatherSchemaFormat(RAIN_WEATHER), weatherTextFormat(RAIN_WEATHER)],
    ['entityLocationAuto', 'entityLocationUser', 'Reply for each character with the one line', 'Reply with one row per character'],
  ];
  const requestWith = (id: TurnPassId, field: Field, template: string) =>
    build(id, scene, { ...plan, prompts: { ...TEST_PROMPTS, [field]: template } });
  type Sent = Pick<TurnPassRequest<ChatMessage>, 'systemPrompt' | 'messages' | 'anatomy'>;
  const textOf = (request: Sent, field: Field) => (field.endsWith('User') ? request.messages[0].content as string : request.systemPrompt);
  const runsOf = (request: Sent, field: Field) => (field.endsWith('User') ? request.anatomy!.messages[0] : request.anatomy!.system);

  it.each(PROMPTS)('%s: sends the format where the chip sits, in the JSON request and in the plain-text one', (id, field, json, text) => {
    const request = requestWith(id, field, `FIRST\n${CHIP}\nLAST`);
    const expectMoved = (sent: Sent, format: string) => {
      const content = textOf(sent, field);
      expect(content.startsWith('FIRST\n')).toBe(true);
      expect(content.split(format)).toHaveLength(2);
      expect(content.endsWith('\nLAST')).toBe(true);
    };
    expectMoved(request, json);
    if (text === undefined) expect(request.textFallback).toBeUndefined();
    else expectMoved(request.textFallback as Sent, text);
  });

  it.each(PROMPTS)('%s: sends no reply format without the chip', (id, field) => {
    const request = requestWith(id, field, 'ONLY THIS');
    expect(textOf(request, field)).toBe('ONLY THIS');
    if (request.textFallback) expect(textOf(request.textFallback as Sent, field)).toBe('ONLY THIS');
  });

  it.each(PROMPTS)('%s: shows in the anatomy as the chip, not as text the app adds', (id, field, json) => {
    const request = requestWith(id, field, `FIRST\n${CHIP}`);
    const content = textOf(request, field);
    const runs = runsOf(request, field);
    expect(runsTile(content, runs)).toBe(true);
    const own = runs.filter(({ chip }) => chip === CHIP);
    expect(own).toHaveLength(1);
    expect(own[0].contextLabel).toBeUndefined();
    expect(content.slice(own[0].start, own[0].end)).toContain(json);
    expect(runs.filter(({ contextLabel }) => contextLabel)).toEqual([]);
  });

  it('sends one empty line before the entity moves where the move chips leave more, and keeps the blank lines after them', () => {
    const request = requestWith('entityLocationAuto', 'entityLocationUser', `Move: <MOVE STATE>\n\n<MOVE OPTIONS>\n\n${CHIP}\n\n\nLAST`);
    const content = request.messages[0].content as string;
    expect(content.startsWith('Move:\n\nThe time is')).toBe(true);
    expect(content.endsWith('\n\n\nLAST')).toBe(true);
  });

  it('keeps a single line break before the entity moves', () => {
    const request = requestWith('entityLocationAuto', 'entityLocationUser', `FIRST\n${CHIP}`);
    expect(request.messages[0].content as string).toMatch(/^FIRST\nThe time is/);
  });

  it('keeps the author’s blank lines after the entity moves where the chip comes first', () => {
    const request = requestWith('entityLocationAuto', 'entityLocationUser', `${CHIP}\nLAST\n\n`);
    expect((request.messages[0].content as string).endsWith('\nLAST\n\n')).toBe(true);
  });
});
