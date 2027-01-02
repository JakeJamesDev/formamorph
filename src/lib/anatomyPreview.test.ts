import { describe, it, expect } from 'vitest';
import {
  buildAnatomyHub, anatomyToggleAvailability, replyFormatPreviewValue, skillsPreviewValue, userMessagePreviewValues,
  type AnatomyConditions, type AnatomyPreviewPrompts, type AnatomyPreviewSettings,
} from './anatomyPreview';
import { runsTile, type AnatomyBlock } from './requestAnatomy';
import { composePreviewValues, SAMPLE_PREVIEW_TURN, SAMPLE_PREVIEW_VALUES, SAMPLE_TURN, type PreviewTurn } from './previewValuePool';
import { PARITY_PROMPTS } from './turnPipeline/parityTestInputs';
import { allGroupedTabs, type PromptTab } from './promptGroups';
import type { ThinkingMode } from '@/contexts/SettingsContext';
import { buildStyledValues } from './sectionStyle';
import { builtinStatTextPrompts } from './statTextPrompts';
import { renderPromptTemplate } from './promptTemplate';
import { PROMPT_TEXT_KEYS } from './promptPresets';
import {
  ACTION_LIST_MESSAGE_VARIABLES, EFFECTS_MESSAGE_VARIABLES, PROMPT_KIND_USER_VARIABLES, PROMPT_KIND_VARIABLES, SKILLS_MESSAGE_VARIABLES,
  TURN_PLAN_MESSAGE_VARIABLES, type PromptKind, type PromptVariable,
} from './promptVariables';
import { resolveChipJump } from './promptJump';
import { entityMovesSchema, ITEM_PICK_SCHEMA, statPickSchema } from './turnPipeline/turnPasses';
import { inventoryPassSchema } from './inventory/pass';
import { skillPassSchema } from './skillPass';
import { weatherPassSchema } from './weatherPass';
import { statRequestSchema } from './statRequest';
import { CLOCK_SCHEMA_FORMAT, clockReadingSchema, type WorldCalendar } from './gameClock';
import {
  defaultSystemPrompt, defaultNarrationUserPrompt, defaultRecapUserPrompt,
  defaultNowLinePrompt, defaultRehydrateUserPrompt, defaultOocDirectivePrompt, defaultActionListPrompt, defaultEffectsPrompt,
  defaultInlinePlanPrompt,
  PROMPT_TEXT_DEFAULTS,
} from '@/components/game/GamePrompts';

const SETTINGS: AnatomyPreviewSettings = {
  thinkingMode: 'off',
  sectionStyle: 'markdown',
  markdownOutput: true,
  paragraphLimit: 'none',
  language: 'English',
  maxTokens: 800,
  memoryDigests: true,
  sceneRecall: true,
  timeContext: false,
  locationAutoApply: false,
};

const valuesFor = (s: AnatomyPreviewSettings) => composePreviewValues({
  paragraphLimit: s.paragraphLimit, maxTokens: s.maxTokens, markdownOutput: s.markdownOutput,
  sectionStyle: s.sectionStyle, limitActiveCharacters: false, activeCharacterLimit: 3, language: s.language,
});

const PROMPTS: AnatomyPreviewPrompts = {
  system: defaultSystemPrompt,
  recap: defaultRecapUserPrompt,
  now: defaultNowLinePrompt,
  recall: defaultRehydrateUserPrompt,
  turn: {
    ...PARITY_PROMPTS,
    narrationUser: defaultNarrationUserPrompt,
    oocDirective: defaultOocDirectivePrompt,
  },
};

const ALL_ON: AnatomyConditions = { recap: true, recall: true, brackets: true, listedActions: true, heldEffects: true };

/** One hub under a settings/condition combination, with the chip pool composed from the same settings. */
const hub = (
  tab: string,
  over: Partial<AnatomyConditions> = {},
  prompts = PROMPTS,
  settingsOver: Partial<AnatomyPreviewSettings> = {},
  turn?: PreviewTurn,
) => {
  // The Player Move: Action prompt is sent only while Auto mode applies moves.
  const settings = { ...SETTINGS, locationAutoApply: tab === 'location', ...settingsOver };
  return buildAnatomyHub(tab, prompts, valuesFor(settings), { ...ALL_ON, ...over }, settings, turn);
};

/** The narration hub's single request, which most of this suite is about. */
const preview = (
  over: Partial<AnatomyConditions> = {},
  prompts = PROMPTS,
  settingsOver: Partial<AnatomyPreviewSettings> = {},
) => hub('narration', over, prompts, settingsOver)[0].blocks;

/** Every label present anywhere in a preview: the editor a run's text was typed in, or what the app
 *  assembled. A chip's run is named by its own token instead — see {@link chipsIn}. */
const labels = (blocks: AnatomyBlock[]) =>
  blocks.flatMap((b) => b.runs.filter((r) => !r.chip).map((r) => r.source ?? r.contextLabel));

/** Every chip token the runs of a preview carry. */
const chipsIn = (blocks: AnatomyBlock[]) =>
  blocks.flatMap((b) => b.runs.flatMap((r) => (r.chip ? [r.chip] : [])));

/** The text one source's authored run actually selects, across every block. */
const textOf = (blocks: AnatomyBlock[], source: string) =>
  blocks.flatMap((b) => b.runs
    .filter((r) => r.source === source && !r.chip)
    .map((r) => b.content.slice(r.start, r.end)));

/** The text one chip's run actually selects, across every block. */
const chipTextOf = (blocks: AnatomyBlock[], chip: string) =>
  blocks.flatMap((b) => b.runs.filter((r) => r.chip === chip).map((r) => b.content.slice(r.start, r.end)));

/** The text one context label's run actually selects, across every block. */
const contextTextOf = (blocks: AnatomyBlock[], label: string) =>
  blocks.flatMap((b) => b.runs.filter((r) => r.contextLabel === label).map((r) => b.content.slice(r.start, r.end)));

const MODES: ThinkingMode[] = ['off', 'precall', 'inline', 'staged'];

const DRAWN_TABS = allGroupedTabs();

describe('current built-in Headers through production request builders', () => {
  it.each(['markdown', 'labels', 'xml'] as const)('%s: tiles every request and renders current user Headers', sectionStyle => {
    const values = buildStyledValues(PROMPT_TEXT_DEFAULTS, sectionStyle);
    const styled = (text: string) => {
      const key = PROMPT_TEXT_KEYS.find(key => PROMPT_TEXT_DEFAULTS[key] === text);
      return key ? values[key] : text;
    };
    const turn = { ...PROMPTS.turn, statText: builtinStatTextPrompts(sectionStyle) };
    for (const key of Object.keys(turn) as (keyof typeof turn)[]) {
      const text = turn[key];
      if (typeof text === 'string') Object.assign(turn, { [key]: styled(text) });
    }
    const prompts: AnatomyPreviewPrompts = {
      system: styled(PROMPTS.system), recap: styled(PROMPTS.recap), now: styled(PROMPTS.now), recall: styled(PROMPTS.recall),
      turn,
    };
    for (const thinkingMode of MODES) {
      for (const tab of DRAWN_TABS) {
        const requests = hub(tab, {}, prompts, { sectionStyle, thinkingMode });
        expect(requests.length, tab).toBeGreaterThan(0);
        for (const request of requests) {
          for (const block of request.blocks) expect(runsTile(block.content, block.runs)).toBe(true);
        }
      }
    }
    const choices = hub('choices', {}, prompts, { sectionStyle })[0];
    const expected = renderPromptTemplate(values.choicesUserPrompt, valuesFor({ ...SETTINGS, sectionStyle }));
    expect(choices.blocks.at(-1)?.content).toBe(expected);
    expect(expected).toContain(sectionStyle === 'xml' ? '<the_scene_just_told_to_me_the_player_character>'
      : sectionStyle === 'labels' ? 'THE SCENE JUST TOLD TO ME, THE PLAYER CHARACTER:'
        : '## The Scene Just Told to Me, the Player Character');
  });
});

describe('the narration hub', () => {
  it('opens with the system message and continues as an alternating conversation', () => {
    const blocks = preview();
    expect(blocks[0].role).toBe('system');
    expect(blocks.slice(1).map((b) => b.role)).toEqual(
      blocks.slice(1).map((_, i) => (i % 2 === 0 ? 'user' : 'assistant')),
    );
    expect(blocks[blocks.length - 1].role).toBe('user');
  });

  it('tiles every block exactly, under every combination of conditions and every mode', () => {
    for (const thinkingMode of MODES) {
      for (const recap of [true, false]) {
        for (const recall of [true, false]) {
          for (const brackets of [true, false]) {
            const blocks = preview({ recap, recall, brackets }, PROMPTS, { thinkingMode });
            blocks.forEach((b) => expect(runsTile(b.content, b.runs)).toBe(true));
          }
        }
      }
    }
  });

  it('tiles every block exactly under every settings combination the toggles do not cover', () => {
    for (const sectionStyle of ['markdown', 'labels', 'xml'] as const) {
      for (const markdownOutput of [true, false]) {
        for (const timeContext of [true, false]) {
          for (const language of ['English', 'French']) {
            const blocks = preview({}, PROMPTS, { sectionStyle, markdownOutput, timeContext, language });
            blocks.forEach((b) => expect(runsTile(b.content, b.runs)).toBe(true));
          }
        }
      }
    }
  });

  it('shows every message the mode sends with every condition on', () => {
    expect(chipsIn(preview())).toEqual(expect.arrayContaining(['<LISTED ACTIONS>', '<HELD EFFECTS>', '<SKILLS>']));
    expect(new Set(labels(preview()))).toEqual(
      new Set([
        'system-template', 'user-template', 'recap', 'now', 'recall', 'direction', 'action-list', 'effects',
        'condensed', 'recalled', 'past-action', 'past-narration',
      ]),
    );
  });

  it('shows the player their own text, not a paraphrase of it', () => {
    const blocks = preview();
    expect(textOf(blocks, 'recap')).toEqual([defaultRecapUserPrompt]);
    expect(textOf(blocks, 'recall')).toEqual([defaultRehydrateUserPrompt]);
    // A join belongs to the run before it, so the direction ends with the blank line before the next message.
    expect(textOf(blocks, 'direction')).toEqual([`${defaultOocDirectivePrompt}\n\n`]);
    expect(textOf(blocks, 'action-list')[0]).toBe(`${defaultActionListPrompt}\n`);
    expect(textOf(blocks, 'effects')[0]).toBe(`${defaultEffectsPrompt}\n`);
    // The now-line is a template, so what lands is its render against this world's values.
    expect(textOf(blocks, 'now')).toEqual([expect.stringContaining('Now you are at')]);
    expect(textOf(blocks, 'system-template').join('')).toContain('You are the narrator stage');
  });

  it('follows an edit to a message through into the request', () => {
    const edited = { ...PROMPTS, recap: 'WHAT HAPPENED BEFORE THIS?' };
    expect(textOf(preview({}, edited), 'recap')).toEqual(['WHAT HAPPENED BEFORE THIS?']);
  });

  it('drops the recap exchange, and the now-line with it, when nothing is condensed', () => {
    const off = labels(preview({ recap: false }));
    expect(off).not.toContain('recap');
    expect(off).not.toContain('now');
    expect(off).not.toContain('condensed');
    // Every turn rides full instead, so nothing is lost — it is just not condensed.
    expect(off.filter((l) => l === 'past-narration')).toHaveLength(4);
  });

  it('drops both recall runs when Scene Recall did not fire', () => {
    const off = labels(preview({ recall: false }));
    expect(off).not.toContain('recall');
    expect(off).not.toContain('recalled');
    expect(labels(preview({ recall: true }))).toContain('recalled');
  });

  it('recalls a scene only from the condensed band, since that is where it is pulled from', () => {
    expect(labels(preview({ recap: false, recall: true }))).not.toContain('recalled');
  });

  it('separates the template the player typed from the action its chip wraps', () => {
    const blocks = preview({ brackets: false });
    const last = blocks[blocks.length - 1];
    expect(chipTextOf([last], '<PLAYER ACTION>'))
      .toEqual(['I take the map and start down toward the causeway.']);
    // The prose around the chip stays the player's own, under its own editor.
    expect(textOf([last], 'user-template').length).toBeGreaterThan(0);
  });

  it('splits the system prompt into the author words and the chips that inject the rest', () => {
    const system = preview()[0];
    const chipRuns = system.runs.filter((r) => r.chip);
    expect(chipRuns.length).toBeGreaterThan(1);
    // Each chip run is named for itself, never lumped under one catch-all.
    expect(new Set(chipsIn([system])).size).toBe(chipRuns.length);
    // A chip's run holds the injected value, never the token that asked for it.
    expect(chipRuns.map((r) => system.content.slice(r.start, r.end)).join('\n')).not.toContain('<WORLD DESCRIPTION>');
    expect(system.content).toContain('Sample Town');
  });

  it('names the length guidance as its own chip, never as world data from the world', () => {
    // A limit has to be set for the chip to render anything at all — 'none' injects nothing.
    const system = preview({}, PROMPTS, { paragraphLimit: 'auto' })[0];
    expect(chipsIn([system])).toContain('<LENGTH GUIDANCE>');
    const guidance = chipTextOf([system], '<LENGTH GUIDANCE>').join('');
    expect(guidance).toContain('paragraph');
    expect(guidance).not.toContain('Sample Town');
  });

  it('is deterministic — the same inputs draw the same request every time', () => {
    expect(preview()).toEqual(preview());
  });
});

describe('the narration hub under the Thinking mode the player runs', () => {
  it('sends the user template and the direction rider only with thinking off', () => {
    for (const thinkingMode of MODES) {
      const has = labels(preview({}, PROMPTS, { thinkingMode }));
      const expected = thinkingMode === 'off';
      expect(has.includes('user-template')).toBe(expected);
      expect(has.includes('direction')).toBe(expected);
    }
  });

  it('shows the inline mode its own plan message, and no other mode that message', () => {
    const inline = preview({}, PROMPTS, { thinkingMode: 'inline' });
    expect(textOf(inline, 'inline-plan')).toEqual([defaultInlinePlanPrompt]);
    for (const thinkingMode of ['off', 'precall', 'staged'] as const) {
      expect(labels(preview({}, PROMPTS, { thinkingMode }))).not.toContain('inline-plan');
    }
  });

  it('shows the planning modes the turn plan they hand the narration', () => {
    for (const thinkingMode of ['precall', 'staged'] as const) {
      const plan = contextTextOf(preview({}, PROMPTS, { thinkingMode }), 'turn-plan');
      expect(plan).toHaveLength(1);
      expect(plan[0]).toContain('Rough notes on what happens this turn');
      expect(plan[0]).toContain('causeway');
    }
    for (const thinkingMode of ['off', 'inline'] as const) {
      expect(labels(preview({}, PROMPTS, { thinkingMode }))).not.toContain('turn-plan');
    }
  });

  it('rides the bracket on the action in every mode, answered by the Direction rider only in off', () => {
    for (const thinkingMode of MODES) {
      const blocks = preview({ brackets: true }, PROMPTS, { thinkingMode });
      const action = contextTextOf(blocks, 'action').join('');
      expect(action).toContain('[keep the tide going out through this scene]');
      expect(labels(blocks).includes('direction')).toBe(thinkingMode === 'off');
      expect(contextTextOf(preview({ brackets: false }, PROMPTS, { thinkingMode }), 'action').join(''))
        .not.toContain('[keep the tide');
    }
  });
});

describe('the narration hub under the output settings the player chose', () => {
  const systemText = (over: Partial<AnatomyPreviewSettings>) => preview({}, PROMPTS, over)[0].content;

  it('renders the system prompt in the section style the player picked', () => {
    const styledSystemText = (sectionStyle: AnatomyPreviewSettings['sectionStyle']) => preview({},
      { ...PROMPTS, system: buildStyledValues(PROMPT_TEXT_DEFAULTS, sectionStyle).systemPrompt }, { sectionStyle })[0].content;
    expect(styledSystemText('markdown')).toContain('## Formatting');
    expect(styledSystemText('xml')).toContain('<formatting>');
    expect(styledSystemText('xml')).not.toContain('## Formatting');
    expect(styledSystemText('labels')).toContain('FORMATTING:');
  });

  it('reflects the markdown-output setting', () => {
    expect(systemText({ markdownOutput: true })).toContain('`**text**` displays text in bold.');
    const off = systemText({ markdownOutput: false });
    expect(off).not.toContain('## Formatting');
    expect(off).not.toContain('`**text**` displays text in bold.');
  });

  it('reflects the paragraph limit and the reply cap it is sized against', () => {
    expect(systemText({ paragraphLimit: 'single' })).toContain('Write a single paragraph.');
    expect(systemText({ paragraphLimit: 'auto', maxTokens: 800 })).toMatch(/Write at most \d+ short paragraphs\./);
    expect(systemText({ paragraphLimit: 'auto', maxTokens: 800 }))
      .not.toEqual(systemText({ paragraphLimit: 'auto', maxTokens: 200 }));
    expect(systemText({ paragraphLimit: 'none' })).not.toContain('short paragraphs');
  });

  it('reflects the AI Language setting', () => {
    expect(systemText({ language: 'French' })).toContain('French');
    expect(systemText({ language: 'English' })).not.toContain('French');
  });
});

describe('the narration hub under the memory settings the player chose', () => {
  it('leaves no recap trace with Memory Summaries off, even with the toggle forced on', () => {
    const off = labels(preview({ recap: true }, PROMPTS, { memoryDigests: false }));
    for (const label of ['recap', 'now', 'condensed', 'recall', 'recalled']) {
      expect(off).not.toContain(label);
    }
    expect(off.filter((l) => l === 'past-narration')).toHaveLength(4);
  });

  it('leaves no recall trace with Scene Recall off, even with the toggle forced on', () => {
    const off = labels(preview({ recall: true }, PROMPTS, { sceneRecall: false }));
    expect(off).not.toContain('recall');
    expect(off).not.toContain('recalled');
    // The band itself is untouched — only the pull from it is gone.
    expect(off).toContain('condensed');
  });

  it('stamps every condensed memory with its in-world time when the clock is riding along', () => {
    // Two digests band with Scene Recall pulling the third, and the fixture's own durations put them at
    // different points of the same day — so each carries its own stamp, not one repeated label.
    const stamped = contextTextOf(preview({}, PROMPTS, { timeContext: true }), 'condensed').join(' ');
    expect([...stamped.matchAll(/\[([^\]]+)\] \S/g)].map((m) => m[1])).toEqual([
      'Day 1, morning — earlier today',
      'Day 1, midday — earlier today',
    ]);
    // The digests themselves are untouched underneath the stamps.
    expect(stamped).toContain('The traveler asked Wren about');
  });

  it('leaves the band unstamped when the clock is not riding along', () => {
    const plain = contextTextOf(preview({}, PROMPTS, { timeContext: false }), 'condensed').join(' ');
    expect(plain).not.toMatch(/\[Day \d/);
    expect(plain).toContain('The traveler asked Wren about');
  });
});

describe('anatomyToggleAvailability', () => {
  it('offers the recap toggle only with Memory Summaries on', () => {
    expect(anatomyToggleAvailability({ ...SETTINGS, memoryDigests: true }).recap).toBe(true);
    expect(anatomyToggleAvailability({ ...SETTINGS, memoryDigests: false }).recap).toBe(false);
  });

  it('offers the recall toggle only where the Recall message itself is available', () => {
    expect(anatomyToggleAvailability(SETTINGS).recall).toBe(true);
    for (const off of [{ memoryDigests: false }, { sceneRecall: false }]) {
      expect(anatomyToggleAvailability({ ...SETTINGS, ...off }).recall).toBe(false);
    }
  });

  it('always offers the bracket toggle — the bracket rides the action in every mode', () => {
    for (const thinkingMode of MODES) {
      expect(anatomyToggleAvailability({ ...SETTINGS, thinkingMode }).brackets).toBe(true);
    }
  });

  it('agrees with what the builder will actually draw', () => {
    for (const memoryDigests of [true, false]) {
      for (const sceneRecall of [true, false]) {
        const over = { memoryDigests, sceneRecall };
        const available = anatomyToggleAvailability({ ...SETTINGS, ...over });
        const drawn = labels(preview(ALL_ON, PROMPTS, over));
        expect(drawn.includes('recap')).toBe(available.recap);
        expect(drawn.includes('recall')).toBe(available.recall);
      }
    }
  });
});

/** Which template each prompt's hub renders as its system prompt, so an edit to it can be traced through. */
const SYSTEM_TEMPLATE: Record<string, string> = {
  narration: 'system', thinking: 'thinking', director: 'director', character: 'character',
  storyboard: 'storyboard', choices: 'choices', statpick: 'statPick', statupdates: 'statUpdates', itempick: 'itemPick',
  location: 'locationChange', movecheck: 'moveCheck', narratedmove: 'narratedMove', entitylocation: 'entityLocation', summary: 'summary', diary: 'diary',
  timepassed: 'timePassed', timeopening: 'openingTime', weather: 'weather', scenetags: 'sceneTags',
  discover: 'discoverEntity', inventory: 'inventory', skilluses: 'skillUses', itemdescription: 'itemDescription',
};

/** The same prompts with one template swapped for a marker that still carries a chip, so both the authored
 *  run and the world data around it stay visible. */
const withMarker = (tab: string, marker: string): AnatomyPreviewPrompts => {
  const key = SYSTEM_TEMPLATE[tab];
  const value = `${marker} <WORLD DESCRIPTION>`;
  return key === 'system'
    ? { ...PROMPTS, system: value }
    : { ...PROMPTS, turn: { ...PROMPTS.turn, [key]: value } };
};

describe('every prompt in the rail has a hub', () => {
  const TABS = DRAWN_TABS;

  it.each(TABS)('draws the request %s is part of', (tab) => {
    const requests = hub(tab);
    expect(requests.length).toBeGreaterThan(0);
    for (const request of requests) {
      expect(request.blocks[0].role).toBe('system');
      expect(request.blocks.length).toBeGreaterThan(1);
    }
  });

  it.each(TABS)('tiles every block of %s exactly', (tab) => {
    for (const thinkingMode of MODES) {
      for (const request of hub(tab, {}, PROMPTS, { thinkingMode })) {
        request.blocks.forEach((b) => expect(runsTile(b.content, b.runs)).toBe(true));
      }
    }
  });

  it.each(TABS)('shows the player their own text in %s, not a paraphrase of it', (tab) => {
    const marked = hub(tab, {}, withMarker(tab, 'MY OWN WORDS'));
    expect(textOf(marked[0].blocks, 'system-template').join('')).toContain('MY OWN WORDS');
    // The chip beside it still renders its value rather than the token that asked for it.
    expect(chipTextOf(marked[0].blocks, '<WORLD DESCRIPTION>').join('')).not.toContain('<WORLD DESCRIPTION>');
  });

  it.each(TABS)('names the request kind %s belongs to', (tab) => {
    for (const request of hub(tab)) expect(request.type).toBeTruthy();
  });
});

describe('the chips that hold a note', () => {
  it.each([
    ['statpick', '<ITEM EFFECTS>'], ['statpick', '<SKILL EFFECTS>'],
    ['statupdates', '<ITEM EFFECTS>'], ['statupdates', '<SKILL EFFECTS>'],
    ['inventory', '<EQUIPMENT SLOTS>'],
  ])('show the editor preview’s example in the %s hub: %s', (tab, chip) => {
    const example = SAMPLE_PREVIEW_VALUES(chip)!;
    expect(example.trim()).not.toBe('');
    const [shown, ...more] = chipTextOf(hub(tab)[0].blocks, chip);
    expect(more).toEqual([]);
    expect(shown).toContain(example);
    expect(shown.length).toBeGreaterThan(example.length);
  });
});

describe('the location hub follows the detection mode', () => {
  // The shipped template asks only about the action, so a narration chip is added here: the two modes
  // send the router at different points of the turn, and this is what that difference looks like.
  const asking = {
    ...PROMPTS,
    turn: { ...PROMPTS.turn, locationChangeUser: 'Action: <PLAYER ACTION>\nStory: <NARRATION>' },
  };
  const narrationIn = (tab: string, locationAutoApply: boolean) => {
    const requests = hub(tab, {}, asking, { locationAutoApply });
    return {
      keys: requests.map((r) => r.key),
      narration: requests[0]?.blocks.some((b) => b.runs.some((r) => r.contextLabel === 'narration')),
      caption: requests[0]?.caption,
    };
  };

  it('draws only the pre-narration request when the mode resolves the move up front', () => {
    const { keys, narration, caption } = narrationIn('location', true);
    expect(keys).toEqual(['locationAuto']);
    // It runs before the story is written, so the narration chip has nothing to fill it with.
    expect(narration).toBe(false);
    // The caption says when the pass is sent, since the description above it can't: that depends on the mode.
    expect(caption).toBe('Sent before the narration. The move applies first, so the whole turn runs in the new place.');
  });

  it('draws no router request when the mode offers the move instead', () => {
    expect(narrationIn('location', false).keys).toEqual([]);
  });

  it('draws the narrated move after the narration in Auto mode', () => {
    const { keys, narration, caption } = narrationIn('narratedmove', true);
    expect(keys).toEqual(['narratedMove']);
    expect(narration).toBe(true);
    expect(caption).toBe('Sent after Player Move: Check, unless its answer is no. The move applies before the rest of the turn.');
  });

  it('draws the offer after the narration when the mode offers the move instead', () => {
    const { keys, narration, caption } = narrationIn('narratedmove', false);
    expect(keys).toEqual(['locationSuggest']);
    expect(narration).toBe(true);
    expect(caption).toBe('Sent after Player Move: Check, unless its answer is no. The move is offered, and you choose whether to take it.');
  });

  it.each([
    [true, 'Sent after the narration when your action moved you nowhere. Player Move: Narration follows unless the answer is no.'],
    [false, 'Sent after the narration. Player Move: Narration follows unless the answer is no.'],
  ])('draws the check itself, not the request it leads to (Move Automatically %s)', (locationAutoApply, text) => {
    const requests = hub('movecheck', {}, asking, { locationAutoApply });
    expect(requests.map((r) => r.type)).toEqual(['moveCheck']);
    expect(narrationIn('movecheck', locationAutoApply)).toMatchObject({ narration: true, caption: text });
  });

  it('draws no check when its prompt is blank', () => {
    expect(hub('movecheck', {}, { ...PROMPTS, turn: { ...PROMPTS.turn, moveCheck: '' } })).toEqual([]);
  });
});

describe('the fan-out hubs', () => {
  it('draws one example subject and names it, rather than repeating the cast', () => {
    for (const tab of ['character', 'diary']) {
      const requests = hub(tab);
      expect(requests).toHaveLength(1);
      expect(requests[0].caption).toBe('This example is Wren.');
      expect(requests[0].blocks.map((b) => b.content).join('')).toContain('Wren');
    }
  });

  it('draws one character note and names its subject', () => {
    const requests = hub('discover');
    expect(requests.map((r) => r.type)).toEqual(['discoverEntity']);
    expect(requests[0].caption).toBe('This example is Wren.');
    const user = requests[0].blocks[requests[0].blocks.length - 1];
    expect(user.content).toContain('Wren');
    expect(user.runs.some((r) => r.chip === '<FIRST PASSAGE>')).toBe(true);
  });
});

describe('the hub and the editor Preview tell one story', () => {
  const text = (tab: string) => hub(tab).flatMap((r) => r.blocks.map((b) => b.content)).join('\n');

  it('renders the same current-turn values the field previews sample', () => {
    const pool = SAMPLE_PREVIEW_VALUES;
    expect(text('scenetags')).toContain(pool('<IN FRAME>'));
    expect(text('statupdates')).toContain(pool('<NARRATION>'));
    expect(text('summary')).toContain(pool('<PLAYER ACTION>'));
    expect(text('character')).toContain(pool('<CHARACTER NAME>'));
  });

  it('describes the subject with the words the sample turn owns', () => {
    expect(text('character')).toContain(SAMPLE_TURN.character.summary);
  });
});

describe('the planning and Diary messages in the hubs', () => {
  const TABS = ['thinking', 'character', 'storyboard', 'diary'] as const;
  const userOf = (tab: string, over: Partial<AnatomyPreviewSettings> = {}, prompts = PROMPTS) => hub(tab, {}, prompts, over)[0].blocks.at(-1)!;
  const valuesIn = (tab: string, over: Partial<AnatomyPreviewSettings> = {}) => {
    const settings = { ...SETTINGS, ...over };
    return userMessagePreviewValues(tab, 'user', PROMPTS, valuesFor(settings), settings);
  };

  it.each(TABS)('%s: draws every chip the message offers, and nothing the template does not hold', (tab) => {
    const user = userOf(tab);
    const offered = PROMPT_KIND_USER_VARIABLES[tab]!.map(({ token }) => token);
    expect(user.runs.every(({ source }) => source === 'user-template')).toBe(true);
    for (const token of offered) expect([token, chipTextOf([user], token).join('').trim()]).not.toEqual([token, '']);
  });

  it.each(TABS)('%s: its editor shows the text the hub shows, and its System editor leaves the chips alone', (tab) => {
    const values = valuesIn(tab);
    const user = userOf(tab);
    for (const [token, value] of Object.entries(values)) expect([token, chipTextOf([user], token)[0].includes(value)]).toEqual([token, true]);
    expect(renderPromptTemplate(PROMPTS.turn[`${tab}User`], values)).toBe(user.content);
    expect(userMessagePreviewValues(tab, 'system', PROMPTS, valuesFor(SETTINGS), SETTINGS)).toEqual({});
  });

  it('shows no recap in the Planning editor with Memory Summaries off, as the request sends none', () => {
    expect(valuesIn('thinking')['<STORY RECAP>']).toContain('The traveler asked Wren about');
    expect(valuesIn('thinking', { memoryDigests: false })['<STORY RECAP>']).toBe('');
  });

  it('keeps the editor values when the author deleted a chip, so it reads right when they add it back', () => {
    const without = { ...PROMPTS, turn: { ...PROMPTS.turn, characterUser: 'Say what you want.' } };
    expect(userOf('character', {}, without).content).toBe('Say what you want.');
    expect(userMessagePreviewValues('character', 'user', without, valuesFor(SETTINGS), SETTINGS)).toEqual(valuesIn('character'));
  });
});

describe('the Reply Format chip in the hubs', () => {
  const CHIP = '<REPLY FORMAT>';
  const TABS = [
    ['statpick', 'system', 'user'], ['itempick', 'system', 'user'], ['inventory', 'user', 'system'], ['skilluses', 'user', 'system'],
    ['timepassed', 'user', 'system'], ['weather', 'user', 'system'], ['entitylocation', 'user', 'system'],
  ] as const;

  it.each(TABS)('%s: draws the format as its chip, and only its %s editor shows the same text', (tab, holder, other) => {
    const [request] = hub(tab);
    const [drawn, ...more] = chipTextOf(request.blocks, CHIP);
    expect(more).toEqual([]);
    expect(drawn.trim()).not.toBe('');
    expect(replyFormatPreviewValue(tab, holder, PROMPTS, SETTINGS)).toEqual({ [CHIP]: drawn });
    // The request sends a chip pasted into the other text as its raw tag, so that editor must not fill it in.
    expect(replyFormatPreviewValue(tab, other, PROMPTS, SETTINGS)).toEqual({});
  });

  it('shows the JSON format of the Clock, not the one for an endpoint that refused JSON', () => {
    expect(chipTextOf(hub('timepassed')[0].blocks, CHIP)).toEqual([CLOCK_SCHEMA_FORMAT]);
  });

  it('keeps the editor text when the author deleted the chip, so it reads right when they add it back', () => {
    const without = { ...PROMPTS, turn: { ...PROMPTS.turn, weatherUser: '<NARRATION>' } };
    expect(chipTextOf(hub('weather', {}, without)[0].blocks, CHIP)).toEqual([]);
    expect(replyFormatPreviewValue('weather', 'user', without, SETTINGS)).toEqual(replyFormatPreviewValue('weather', 'user', PROMPTS, SETTINGS));
  });

  it('shows the example Skill as a list of names in the Skill Updates hub, and with its result for the Director', () => {
    const [names] = hub('skilluses').flatMap(({ blocks }) => chipTextOf(blocks, '<SKILLS>'));
    const [outcomes] = hub('director').flatMap(({ blocks }) => chipTextOf(blocks, '<SKILLS>'));
    expect(names).toBe(skillsPreviewValue('skilluses')['<SKILLS>']);
    expect(outcomes).toContain('Holds the ferry level through rough water.');
    expect(names).not.toBe(outcomes);
  });

  it('gives a prompt without the chip no value', () => {
    expect(replyFormatPreviewValue('choices', 'system', PROMPTS, SETTINGS)).toEqual({});
  });
});

describe('every chip a prompt offers shows in its hub', () => {
  // Every offered chip is placed in the text that offers it, so a new chip with no value in the hub fails here.
  const holding = (variables: readonly PromptVariable[]) => variables.map(({ token }) => token).join('\n');
  const shownIn = (tab: string, prompts: AnatomyPreviewPrompts, thinkingMode: ThinkingMode = 'off') =>
    hub(tab, {}, prompts, { thinkingMode, timeContext: true, language: 'French', paragraphLimit: 'auto' })[0];
  const check = (tab: PromptTab, source: string, variables: readonly PromptVariable[], prompts: AnatomyPreviewPrompts, thinkingMode?: ThinkingMode) => {
    const request = shownIn(tab, prompts, thinkingMode);
    for (const { token } of variables) {
      const runs = request.blocks.flatMap((b) => b.runs.filter((r) => r.chip === token && r.source === source).map((r) => b.content.slice(r.start, r.end)));
      expect([tab, token, runs.join('').trim() !== '']).toEqual([tab, token, true]);
      expect(resolveChipJump(source as Parameters<typeof resolveChipJump>[0], request.type, token)).toMatchObject({ tab, chip: token });
    }
  };

  it.each(DRAWN_TABS.filter((tab): tab is PromptTab & PromptKind => tab in PROMPT_KIND_VARIABLES))('%s, in its System Prompt', (tab) => {
    const variables = PROMPT_KIND_VARIABLES[tab];
    const key = SYSTEM_TEMPLATE[tab];
    const prompts = key === 'system' ? { ...PROMPTS, system: holding(variables) } : { ...PROMPTS, turn: { ...PROMPTS.turn, [key]: holding(variables) } };
    check(tab, 'system-template', variables, prompts);
  });

  it.each(DRAWN_TABS.filter((tab): tab is PromptTab & PromptKind => tab in PROMPT_KIND_USER_VARIABLES))('%s, in its User Message', (tab) => {
    // The example note has no later material, and that chip is an ordinary one.
    const variables = PROMPT_KIND_USER_VARIABLES[tab]!.filter(({ token }) => token !== '<LATER MATERIAL>');
    const key = tab === 'narration' ? 'narrationUser' : `${SYSTEM_TEMPLATE[tab]}User`;
    check(tab, 'user-template', variables, { ...PROMPTS, turn: { ...PROMPTS.turn, [key]: holding(variables) } }, 'precall');
  });

  it.each([
    ['skills', SKILLS_MESSAGE_VARIABLES, 'off'], ['turn-plan', TURN_PLAN_MESSAGE_VARIABLES, 'precall'],
    // A planning mode tells these two in the plan, so its narration request sends neither default message.
    ['action-list', ACTION_LIST_MESSAGE_VARIABLES, 'off'], ['effects', EFFECTS_MESSAGE_VARIABLES, 'off'],
  ] as const)('narration, in its %s message', (field, variables, mode) => {
    check('narration', field, variables, PROMPTS, mode);
    for (const { token } of variables) expect(resolveChipJump(field, 'narration', token)).toMatchObject({ surface: 'messages', field });
  });
});

describe('the JSON shape in the hubs', () => {
  const { statRequest, slots, skills, weather, moves } = SAMPLE_PREVIEW_TURN;
  const SHAPES: Partial<Record<string, unknown>> = {
    statupdates: statRequestSchema(statRequest), statpick: statPickSchema(statRequest), itempick: ITEM_PICK_SCHEMA,
    inventory: inventoryPassSchema(slots), skilluses: skillPassSchema(skills), entitylocation: entityMovesSchema(moves),
    timepassed: clockReadingSchema(), weather: weatherPassSchema(weather.offered),
  };

  it.each(DRAWN_TABS)('%s: carries the schema its request sends, or none', (tab) => {
    const requests = hub(tab);
    expect(requests.length).toBeGreaterThan(0);
    for (const { responseSchema } of requests) expect(responseSchema).toEqual(SHAPES[tab]);
  });

  it('draws the Stat Updates request that sends the JSON shape, with the Skill note its editor shows', () => {
    const builtin = { ...PROMPTS, turn: { ...PROMPTS.turn, statText: builtinStatTextPrompts('markdown') } };
    const [note] = chipTextOf(hub('statupdates', {}, builtin)[0].blocks, '<SKILL EFFECTS>');
    expect(note).toContain('it gets 0 here');
    expect(note).not.toContain('it stays off the list here');
  });
});

describe('the hubs in a running game', () => {
  const live: PreviewTurn = {
    ...SAMPLE_PREVIEW_TURN,
    slots: ['Left Claw', 'Tail'],
    present: [{ entity: { id: 'mara', name: 'Mara', aiSummary: 'A bell founder.' }, stats: 'Calm: 4/10' }, { entity: { id: 'oskar', name: 'Oskar' }, stats: '' }],
    moves: [
      { name: 'Mara', entity: { id: 'mara', name: 'Mara' }, moveClock: 600 }, { name: 'Oskar', entity: { id: 'oskar', name: 'Oskar' }, moveClock: 600 },
    ],
  };
  const inGame = (tab: string, turn: PreviewTurn = live) => hub(tab, {}, PROMPTS, {}, turn);
  const FORMAT = '<REPLY FORMAT>';

  it("shows the game's slots in the Inventory Updates format, and the example's outside a game", () => {
    const slots = (turn?: PreviewTurn) => chipTextOf(hub('inventory', {}, PROMPTS, {}, turn)[0].blocks, '<EQUIPMENT SLOTS>').join('');
    expect(slots(live)).toContain('Left Claw, Tail');
    expect(slots()).toContain(SAMPLE_TURN.slots.join(', '));
    expect(replyFormatPreviewValue('inventory', 'user', PROMPTS, SETTINGS, live)[FORMAT]).toBe(chipTextOf(inGame('inventory')[0].blocks, FORMAT)[0]);
  });

  it('leaves the slot rules out of a world without slots, as the request does', () => {
    const [bare] = chipTextOf(inGame('inventory', { ...live, slots: [] })[0].blocks, FORMAT);
    const [withSlots] = chipTextOf(inGame('inventory')[0].blocks, FORMAT);
    expect(bare).not.toBe(withSlots);
    expect(bare.length).toBeLessThan(withSlots.length);
  });

  it('names the present entities in the Entity Move format, and the example outside a game', () => {
    const format = (turn?: PreviewTurn) => chipTextOf(hub('entitylocation', {}, PROMPTS, {}, turn)[0].blocks, FORMAT).join('');
    for (const name of ['Mara', 'Oskar']) {
      expect(format(live)).toContain(name);
      expect(format()).not.toContain(name);
    }
    expect(format()).toContain('Wren');
    expect(format(live)).not.toContain('Wren');
    expect(inGame('entitylocation')[0].caption).toBe('Sent once with the location request, for every entity that can follow you.');
    expect(hub('entitylocation')[0].caption).toContain('This example is Wren.');
  });

  it('draws the Character and Storyboard requests for who is present', () => {
    expect(inGame('character')[0].caption).toBe('This example is Mara.');
    expect(chipTextOf(inGame('character')[0].blocks, '<CHARACTER IDENTITY>').join('')).toContain('A bell founder.');
    expect(chipTextOf(inGame('storyboard')[0].blocks, '<OTHERS PRESENT>').join('')).toContain('Oskar');
  });

  it("tells a clock set back in the daypart of the game's own calendar", () => {
    const told = [{ facts: { kind: 'clock' as const, from: 6, to: 4 }, count: 1 }];
    const line = (calendar?: WorldCalendar) => hub('narration', { listedActions: true }, PROMPTS, {}, { ...live, toldActions: told, calendar })
      .flatMap(({ blocks }) => chipTextOf(blocks, '<LISTED ACTIONS>')).join('');
    expect(line({ startHour: 18 })).toContain('it is night, 2 hours earlier');
    expect(line()).toContain('it is midday, 2 hours earlier');
  });

  it('draws the example request where the game would send none', () => {
    const nobody = { ...live, present: [], moves: [], skills: [], statRequest: { ...live.statRequest, targets: [] } };
    expect(inGame('character', nobody)[0].caption).toBe('This example is Wren.');
    expect(inGame('entitylocation', nobody)).toHaveLength(1);
    expect(inGame('skilluses', nobody)).toHaveLength(1);
    expect(inGame('statupdates', nobody)).toHaveLength(1);
    // The Director request goes out without Skills, so its chip stays empty.
    expect(chipTextOf(inGame('director', nobody)[0].blocks, '<SKILLS>').join('').trim()).toBe('');
  });

  it("fills Chip Options and the Preview tab from the game's turn", () => {
    const pool = composePreviewValues({
      paragraphLimit: 'none', maxTokens: 800, markdownOutput: true, sectionStyle: 'markdown', limitActiveCharacters: false, activeCharacterLimit: 3, language: 'English',
    }, undefined, { ...live, statItems: ['Brass Bell'], heldEffects: 'Soaked' });
    expect([pool('<EQUIPMENT SLOTS>'), pool('<ITEM EFFECTS>'), pool('<HELD EFFECTS>'), pool('<CHARACTER NAME>')])
      .toEqual(['Left Claw, Tail', 'Brass Bell', 'Soaked', 'Mara']);
  });
});
