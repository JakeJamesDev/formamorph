// The item open in the World Editor goes with every question that reads the world: its page is sent and named as a
// source whatever the search finds, and a question about the app keeps the flag, links and follow-up it has with none open.
import { describe, expect, it, vi } from 'vitest';
import { createDocsIndex, SECTION_CHAR_LIMIT } from '@/lib/docs/docsIndex';
import { encodePlaceholderToken } from '@/lib/placeholders';
import type { Surface } from '@/lib/surface/surfaceRegistry';
import { blankItem } from '@/lib/items';
import { sseReply, sseResponse, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import { isIntentRequest, isPickRequest, NO_PICK, openWorld } from '@/test/helpFixtures';
import { phValues } from '@/test/placeholderValues';
import type { Entity, Item, Stat, Tool } from '@/types';
import { GENERAL_KNOWLEDGE_MARKER } from './generalKnowledge';
import { focusOn, type HelpFocus, type HelpFocusKind } from './helpFocus';
import { askHelp, HELP_WORLD_CHAR_BUDGET, HELP_WORLD_SECTION_LIMIT, type EarlierExchange, type HelpEvent, type HelpQuestion } from './helpSession';
import { helpSettingsOf, type HelpSettingsChange } from './helpSettings';
import type { HelpTrace } from './helpTrace';
import type { OpenWorld } from './helpWorld';
import { focusSource, isWorldSource } from './helpWorldSource';
import { DETAILS_FOCUS, EQUIPMENT_FOCUS } from './sharedFocus';
import type { WorldIndexInput } from './worldKinds/worldLists';

const index = createDocsIndex({
  pages: {
    'World-Editor-Traits': '# World Editor: Traits\n\nTraits change stats.\n\n## The Panel\n\nA trait has a name.\n',
    'World-Editor-Dictionary': '# World Editor: Dictionary\n\nAn entry holds lore.\n\n## Details\n\nThe name and the text.\n',
    Tools: '# Tools\n\nA Tool answers the AI.\n\n## How to Add a Tool to a World\n\n1. Select **Add**.\n',
    Entities: '# Entities\n\nAn entity is a character the narrator plays.\n\n## How to Add an Entity\n\n1. Select **Add**.\n',
    Saving: '# Saving\n\nThe game writes a save file.\n\n## How to Export a Backup\n\n1. Select **Export Backup**.\n\n## How to Restore It\n\n1. Select **Restore**.\n',
    Themes: '# Themes\n\nA theme colors the app.\n\n## How to Restore It\n\n1. Select **Restore**.\n',
  },
});

const stat = (id: string, name: string, description: string): Stat =>
  ({ id, name, type: 'number', description, min: 0, max: 100, value: 10, regen: 0, descriptors: [] });
const mara: Entity = {
  id: 'mara', name: 'Mara', playerDescription: 'A widow with a lantern.', stats: [stat('rage', 'Rage', 'How angry she is.')],
  placeholders: [{ id: 'ph-mood', name: 'Mood', values: phValues(['Calm', 'Sharp']) }],
};
const bram: Entity = { id: 'bram', name: 'Bram', playerDescription: 'A smith with one eye.' };
const chip = encodePlaceholderToken({ id: 'ph-order', mode: 'world', placementId: 'p1' });

const sedge = (entities: Entity[] = [mara, bram]): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [], promptOverrides: { systemPrompt: 'Speak in fog.' } },
  placeholders: [{ id: 'ph-order', name: 'Order', values: phValues(['Ash', 'Salt']) }],
  stats: [stat('warmth', 'Warmth', 'Falls in the cold.')],
  locations: [{ id: 'harbor', name: 'Harbor Steps', playerDescription: 'Wet stone by the tide.' }],
  traits: [{ id: 'knight', name: `Knight of ${chip}`, playerDescription: 'Sworn to the fen.', modifiers: [] }],
  entities,
  items: [{ ...blankItem('sword', 'Sword'), playerDescription: 'Notched along the edge.' }],
  effects: [{ id: 'chill', name: 'Chill', description: 'Cold to the bone.', duration: { kind: 'permanent' }, modifiers: [] }],
  skills: [{ id: 'mend', name: 'Mend', description: 'Closes a cut.', target: 'one', rows: [] }],
  dictionaries: [{ id: 'book', name: 'Lore', entries: [{ id: 'pact', name: '', key: ['ashen pact'], value: 'An oath sworn in smoke.' }] }, { id: 'almanac', name: 'Almanac', description: 'Weather kept by the ferrymen.', entries: [] }],
  options: [{ id: 'pace', name: 'Pace', playerDescription: 'How fast days pass.', type: 'boolean', shownToPlayer: true, midGame: false, default: false }],
  scripts: [{ id: 'weather', name: 'Weather Roll', timing: 'after', code: 'stats.Warmth.value = 2;' }],
  tools: [{ id: 'surf', name: 'surf', description: 'Rides the tide.', params: [], emptyResult: '{}', offeredTo: ['narration'], handler: { kind: 'template', body: 'Yes.' } }],
} as WorldIndexInput);

const editorWorld = (world: () => WorldIndexInput = sedge): OpenWorld => ({ ...openWorld(), lean: 'editor', world });
const editor = (...tabs: string[]): Surface => ({ screen: 'mainMenu', dialog: 'worldEditor', tabs }) as Surface;

const MARA: Open = { focus: focusOn('entity', mara), surface: editor('worldEditor.entities', 'worldEditorEntity.profile') };
interface Open { focus: HelpFocus; surface: Surface }

const THIS = 'What does this do?';

type FetchSpy = ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;
interface SentBody { messages: { role: string; content: string }[] }

function endpoint({ answer = 'It does that.', intent = 'Help' }: { answer?: string; intent?: string } = {}) {
  const answers: FetchSpy = vi.fn(async () => sseResponse(sseReply(answer)));
  const fetchImpl = (async (url: string, init: RequestInit) => {
    if (isIntentRequest(init)) return sseResponse(sseReply(`Intent: ${intent}\nSecond ask: no`));
    return isPickRequest(init) ? sseResponse(sseReply(NO_PICK)) : answers(url, init);
  }) as unknown as typeof fetch;
  return { fetchImpl, answers };
}

const NO_SEARCH = { keyword: false, aiPicks: false, semantic: false };

/** Asks one question and gives the answer request's user message, the last event and the trace. */
async function ask(question: string, over: Partial<HelpQuestion> = {}, settings: HelpSettingsChange = {}, reply: Parameters<typeof endpoint>[0] = {}) {
  const { fetchImpl, answers } = endpoint(reply);
  const events: HelpEvent[] = [];
  for await (const event of askHelp({
    question, settings: helpSettingsOf({ mascot: false, sources: { keyword: true, aiPicks: false, semantic: false }, ...settings }),
    snapshot: textSnapshot(textTarget()), index, world: editorWorld(), fetchImpl, ...over,
  })) events.push(event);
  const body = answers.mock.calls[0][1].body as string;
  const message = (JSON.parse(body) as SentBody).messages.at(-1)!.content;
  const done = events.find((event): event is Extract<HelpEvent, { type: 'done' }> => event.type === 'done')!;
  const trace = events.filter((event): event is { type: 'trace'; trace: HelpTrace } => event.type === 'trace').at(-1)!.trace;
  const worldSections = (/<world>[\s\S]*?<\/world>/.exec(message)?.[0] ?? '').match(/<section kind=[\s\S]*?<\/section>/g) ?? [];
  const streamed = events.filter((event): event is Extract<HelpEvent, { type: 'answer' }> => event.type === 'answer');
  return { body, message, worldSections, streamed, done, trace, guide: /<guide>[\s\S]*?<\/guide>/.exec(message)?.[0], worldSources: done.sources.filter(isWorldSource) };
}

describe('a question that does not name the open item', () => {
  // One case per focus kind: a new kind with no case here fails typecheck.
  const KINDS: Record<HelpFocusKind, readonly [HelpFocus, Surface, string]> = {
    stat: [focusOn('stat', { id: 'warmth', name: 'Warmth' }), editor('worldEditor.stats', 'worldEditorStat.details'), 'Falls in the cold.'],
    trait: [focusOn('trait', { id: 'knight', name: `Knight of ${chip}` }), editor('worldEditor.traits', 'worldEditorTrait.details'), 'Sworn to the fen.'],
    entity: [MARA.focus, MARA.surface, 'A widow with a lantern.'],
    location: [focusOn('location', { id: 'harbor', name: 'Harbor Steps' }), editor('worldEditor.locations', 'worldEditorLocation.details'), 'Wet stone by the tide.'],
    // An entry with only keywords has no name of its own.
    dictionary: [focusOn('dictionary', { id: 'pact', name: '' }), editor('worldEditor.dictionary', 'worldEditorEntry.details'), 'An oath sworn in smoke.'],
    book: [focusOn('book', { id: 'almanac', name: 'Almanac' }), editor('worldEditor.dictionary', 'worldEditorBook.details'), 'Weather kept by the ferrymen.'],
    item: [focusOn('item', { id: 'sword', name: 'Sword' }), editor('worldEditor.items', 'worldEditorItem.profile'), 'Notched along the edge.'],
    effect: [focusOn('effect', { id: 'chill', name: 'Chill' }), editor('worldEditor.effects', 'worldEditorEffect.profile'), 'Cold to the bone.'],
    skill: [focusOn('skill', { id: 'mend', name: 'Mend' }), editor('worldEditor.skills', 'worldEditorSkill.profile'), 'Closes a cut.'],
    option: [focusOn('option', { id: 'pace', name: 'Pace' }), editor('worldEditor.options'), 'How fast days pass.'],
    tool: [focusOn('tool', { id: 'surf', name: 'surf' }), editor('worldEditor.tools'), 'Rides the tide.'],
    script: [focusOn('script', { id: 'weather', name: 'Weather Roll' }), editor('worldEditor.scripts'), 'stats.Warmth.value = 2;'],
    prompt: [focusOn('prompt', { id: 'narration', name: 'Narration Prompt' }), editor('worldEditor.overview', 'worldEditorOverview.prompts'), 'Speak in fog.'],
    details: [DETAILS_FOCUS, editor('worldEditor.overview', 'worldEditorOverview.details'), 'World Name: Sedge'],
    equipment: [EQUIPMENT_FOCUS, editor('worldEditor.items'), '**Slots:** none'],
    placeholder: [focusOn('placeholder', { id: 'ph-order', name: 'Order' }), editor('worldEditor.placeholders', 'worldEditorPlaceholder.details'), '"Ash" (weight 1)'],
  };
  it.each([
    ...Object.entries(KINDS).map(([kind, open]) => [kind, ...open] as const),
    ['owned placeholder', focusOn('placeholder', { id: 'ph-mood', name: 'Mood' }), editor('worldEditor.entities', 'worldEditorEntity.placeholders', 'worldEditorPlaceholder.details'), 'Placeholder of Mara'],
    ['entity stat', focusOn('stat', { id: 'rage', name: 'Rage' }), editor('worldEditor.entities', 'worldEditorEntity.stats', 'worldEditorStat.details'), 'How angry she is.'],
    ['entity on the Openings tab', MARA.focus, editor('worldEditor.openings'), 'A widow with a lantern.'],
    ['location on the Openings tab', focusOn('location', { id: 'harbor', name: 'Harbor Steps' }), editor('worldEditor.openings'), 'Wet stone by the tide.'],
  ] as const)('sends its page next to the question and lists it as the first world source: %s', async (_, focus, surface, text) => {
    const { worldSections, worldSources, done } = await ask(THIS, { focus, surface });
    const { worldKind, id } = focusSource(focus);
    expect(worldSections.at(-1)).toContain(text);
    expect(worldSources[0]).toMatchObject({ worldKind, id });
    expect(done.pin).toEqual(worldSources[0]);
  });

  it('sends it with every search source off', async () => {
    const { worldSections, worldSources } = await ask(THIS, MARA, { sources: NO_SEARCH });
    expect(worldSections).toHaveLength(1);
    expect(worldSections.at(-1)).toContain('A widow with a lantern.');
    expect(worldSources).toEqual([{ kind: 'world', worldKind: 'entity', id: 'mara', name: 'Mara' }]);
  });

  it('sends it with every search source off from a screen the guide explains', async () => {
    const focus = focusOn('dictionary', { id: 'pact', name: '' });
    const { worldSections, guide } = await ask(THIS, { focus, surface: editor('worldEditor.dictionary', 'worldEditorEntry.details') }, { sources: NO_SEARCH });
    expect(worldSections).toHaveLength(1);
    expect(worldSections.at(-1)).toContain('An oath sworn in smoke.');
    expect(guide).toContain('The name and the text.');
  });

  it('marks it sent in the trace', async () => {
    expect((await ask(THIS, MARA)).trace.sent).toContainEqual({ kind: 'world', worldKind: 'entity', id: 'mara', name: 'Mara' });
  });

  it('sends nothing for an item the world does not hold', async () => {
    const focus = focusOn('tool', { id: 'new', name: 'new_tool' });
    const { done, message } = await ask(THIS, { focus, surface: editor('worldEditor.tools') });
    expect(done.pin).toBeUndefined();
    expect(message).toContain('Tools tab of the World Tool new_tool.');
  });
});

describe('the open item beside the search', () => {
  it('is the entry open inside a dictionary, and its page names the dictionary', async () => {
    const focus = focusOn('dictionary', { id: 'pact', name: '' });
    const { worldSections, worldSources } = await ask(THIS, { focus, surface: editor('worldEditor.dictionary', 'worldEditorEntry.details') });
    expect(worldSections.at(-1)).toContain('Entry in Lore');
    expect(worldSources[0]).toMatchObject({ worldKind: 'dictionary', id: 'pact' });
  });

  it('goes once when the question names it too', async () => {
    const { worldSections, worldSources } = await ask('Who is Mara, the widow with a lantern?', MARA);
    expect(worldSections.filter((section) => section.includes('A widow with a lantern.'))).toHaveLength(1);
    expect(worldSources.filter((source) => source.id === 'mara')).toHaveLength(1);
  });

  it('leaves room for another item the question names', async () => {
    const { worldSections, worldSources } = await ask('Does this know Bram the smith?', MARA);
    expect(worldSections.at(-1)).toContain('A widow with a lantern.');
    expect(worldSections.join()).toContain('A smith with one eye.');
    expect(worldSources.map((source) => source.id)).toEqual(expect.arrayContaining(['mara', 'bram']));
  });

  it('counts toward the section limit and the character budget', async () => {
    const crowd = (count: number, words: number) => () => sedge([mara, ...Array.from({ length: count }, (_, at): Entity => ({
      id: `guard-${at}`, name: `Guard ${at}`, playerDescription: 'A guard who keeps the gate. '.repeat(words),
    }))]);
    const many = await ask('Which guard keeps the gate?', { ...MARA, world: editorWorld(crowd(8, 1)) });
    expect(many.worldSections).toHaveLength(HELP_WORLD_SECTION_LIMIT);
    expect(many.worldSections.at(-1)).toContain('A widow with a lantern.');
    const long = await ask('Which guard keeps the gate?', { ...MARA, world: editorWorld(crowd(8, 150)) });
    expect(long.worldSections.length).toBeGreaterThan(1);
    expect(long.worldSections.length).toBeLessThan(HELP_WORLD_SECTION_LIMIT);
    expect(long.worldSections.join('').length).toBeLessThan(HELP_WORLD_CHAR_BUDGET + 500);
  });
});

describe('the name of the open item in the request', () => {
  const KNIGHT: Open = { focus: focusOn('trait', { id: 'knight', name: `Knight of ${chip}` }, sedge().placeholders), surface: editor('worldEditor.traits', 'worldEditorTrait.details') };

  it.each([['its page', {}], ['Read the World off', { readWorld: false }]])('reads a chip by name, with %s', async (_, settings) => {
    const { message, trace } = await ask(THIS, KNIGHT, settings);
    const screenLine = message.split('\n').find((line) => line.startsWith('The player asks from this screen:'));
    expect(screenLine).toContain('Details tab of the trait Knight of {Order}.');
    expect(screenLine).not.toContain('{{ph:');
    expect(trace.focus).toBe('trait Knight of {Order}');
  });

  it('takes the name of the page for an item with no name of its own', async () => {
    const { message } = await ask(THIS, { focus: focusOn('dictionary', { id: 'pact', name: '' }), surface: editor('worldEditor.dictionary', 'worldEditorEntry.details') });
    expect(message).toContain('of the dictionary entry ashen pact.');
  });

  it('names no item that has neither a name nor a page', async () => {
    const { message } = await ask(THIS, { focus: focusOn('tool', { id: 'new', name: '' }), surface: editor('worldEditor.tools') });
    expect(message).toContain('this screen: World Editor dialog, Tools tab.');
  });
});

describe('a question about the app with an item open', () => {
  const BACKUP = 'How do I export a backup?';
  /** The same screen with nothing selected, so the two requests differ in the open item alone. */
  const none = { surface: MARA.surface };
  const facts = ({ done, guide }: Awaited<ReturnType<typeof ask>>) => ({ guide, flagged: done.flagged, nearest: done.nearest, docs: done.sources.filter((source) => !isWorldSource(source)), lead: done.lead });

  it.each([
    ['an answer from the guide', BACKUP, 'Select **Export Backup**.'],
    ['a marked answer', BACKUP, `${GENERAL_KNOWLEDGE_MARKER}\nCopy the folder.`],
  ])('keeps the guide, the flag and the nearest sections: %s', async (_, question, answer) => {
    expect(facts(await ask(question, MARA, {}, { answer }))).toEqual(facts(await ask(question, none, {}, { answer })));
  });

  // With the screen unexplained by the guide, no lead section backs the answer either.
  const BARE_SCREEN = MARA.surface;
  const noGuide = createDocsIndex({ pages: { Other: '# Other\n\nNothing.\n' } });
  const UNKNOWN = 'Why is the sky blue?';

  it('flags an answer that only the open item could back, as with none open', async () => {
    for (const settings of [{}, { intentClassifier: true }]) {
      const withItem = await ask(UNKNOWN, { focus: MARA.focus, surface: BARE_SCREEN, index: noGuide }, settings);
      expect(withItem.worldSources).toHaveLength(1);
      expect(withItem.done.flagged).toBe(true);
    }
    const world = await ask(UNKNOWN, { focus: MARA.focus, surface: BARE_SCREEN, index: noGuide }, { intentClassifier: true }, { intent: 'World' });
    expect(world.done.flagged).toBe(false);
  });

  it('flags a marked answer on a question sorted as World, where the open item is what the request rests on', async () => {
    const marked = { intent: 'World', answer: `${GENERAL_KNOWLEDGE_MARKER}\nLight scatters.` };
    expect((await ask(UNKNOWN, MARA, { intentClassifier: true }, marked)).done.flagged).toBe(true);
  });

  it.each([['with no marker', 'Light scatters.'], ['with the marker', `${GENERAL_KNOWLEDGE_MARKER}\nLight scatters.`]])('flags no answer while every search source is off, as with none open: %s', async (_, answer) => {
    const flags = async (over: Partial<HelpQuestion>) => {
      const { done, streamed } = await ask(UNKNOWN, { ...over, index: noGuide }, { sources: NO_SEARCH }, { answer });
      return [...streamed, done].some((event) => event.flagged);
    };
    expect(await flags(none)).toBe(false);
    expect(await flags(MARA)).toBe(false);
  });

  it('favors the same guide page in the follow-up', async () => {
    const followUp = async (open: Partial<Open>) => {
      const first = await ask(BACKUP, open, {}, { answer: 'Select **Export Backup**.' });
      const history: EarlierExchange[] = [{ question: BACKUP, answer: first.done.text, sources: first.done.sources, lead: first.done.lead, pin: first.done.pin }];
      return (await ask('How do I restore it?', { ...open, history })).guide;
    };
    const withItem = await followUp(MARA);
    expect(withItem).toBe(await followUp(none));
    expect(withItem!.indexOf('page="Saving"')).not.toBe(-1);
  });
});

describe('a follow-up after an answer from the open screen and the open item alone', () => {
  it('favors the page of the open screen, as with no item open', async () => {
    const twins = createDocsIndex({
      pages: {
        Saving: '# Saving\n\n## How to Rename\n\nType the new label.\n',
        'World-Editor-Entities': '# World Editor: Entities\n\n## The Panel\n\nThe open entity.\n\n## How to Rename\n\nType the new label.\n',
      },
    });
    const followUp = async (open: Partial<Open>) => {
      const first = await ask(THIS, { ...open, index: twins });
      const { sources, lead, pin } = first.done;
      expect(sources).toHaveLength(open.focus ? 2 : 1);
      const history: EarlierExchange[] = [{ question: THIS, answer: first.done.text, sources, lead, pin }];
      return (await ask('rename it?', { index: twins, history })).done.sources[0];
    };
    const withItem = await followUp(MARA);
    expect(withItem).toMatchObject({ page: 'World-Editor-Entities' });
    expect(withItem).toEqual(await followUp({ surface: MARA.surface }));
  });
});

describe('an open item whose text holds its own headings', () => {
  const chapters = (words: number): Entity => ({ ...mara, playerDescription: `A widow with a lantern.\n\n# The Lantern\n\nIts oil never runs out. ${'It burns. '.repeat(words)}\n\n## The Widow\n\nShe waits at the ferry. ${'She waits. '.repeat(words)}` });

  it('goes whole, as one section, also when the question finds a later part', async () => {
    const { worldSections, worldSources } = await ask('Does the lantern oil run out?', { ...MARA, world: editorWorld(() => sedge([chapters(1), bram])) });
    for (const text of ['A widow with a lantern.', 'Its oil never runs out.', 'She waits at the ferry.']) {
      expect(worldSections.filter((section) => section.includes(text))).toHaveLength(1);
      expect(worldSections.at(-1)).toContain(text);
    }
    expect(worldSources.filter((source) => source.id === 'mara')).toHaveLength(1);
  });

  it('goes up to the size of one section when the page is longer', async () => {
    const { worldSections } = await ask(THIS, { ...MARA, world: editorWorld(() => sedge([chapters(300), bram])) });
    expect(worldSections.at(-1)).toContain('A widow with a lantern.');
    expect(worldSections.at(-1)).toContain('Its oil never runs out.');
    expect(worldSections.at(-1)!.length).toBeLessThan(SECTION_CHAR_LIMIT + 200);
    expect(worldSections.at(-1)).not.toContain('She waits at the ferry.');
  });
});

describe('an open item whose page is too long for one section', () => {
  const long = (word: string, count = 80) => Array.from({ length: count }, (_, at) => `${word} ${at} of a long account of the sword.`).join('\n\n');
  const sword = (patch: Partial<Item> = {}): Item => ({
    ...blankItem('sword', 'Sword'), unidentifiedName: 'Old Blade', playerDescription: long('Chapter'), aiDescription: long('Verse'),
    scripts: [{ id: 's1', name: 'Swing', timing: 'used', code: 'swingTheSword();' }], ...patch,
  });
  const askOn = (tab: string, item = sword(), question = THIS) =>
    ask(question, { focus: focusOn('item', item), surface: editor(...tab.split(' ')), world: editorWorld(() => ({ ...sedge(), items: [item] })) });
  /** The pinned page, without its `<section>` tags. */
  const pinOf = ({ worldSections }: Awaited<ReturnType<typeof ask>>) => worldSections.at(-1)!.replace(/^<section[^>]*>\n?|\n?<\/section>$/g, '');
  const headingsOf = (page: string) => [...page.matchAll(/^### (.+)$/gm)].map(([, label]) => label);

  it.each([
    ['the Scripts tab', 'worldEditor.items worldEditorItem.scripts', 'Scripts', 'swingTheSword();'],
    ['the Modifiers tab', 'worldEditor.items worldEditorItem.effects', 'Modifiers', 'None'],
    ['its script on the Scripts screen', 'worldEditor.scripts', 'Scripts', 'swingTheSword();'],
  ])('starts with the part of %s, under the name of the item', async (_, tab, heading, text) => {
    const page = pinOf(await askOn(tab));
    expect(page.startsWith(`# Sword\n\nItem\n\n### ${heading}\n`)).toBe(true);
    expect(page.split('\n\n### ')[1]).toContain(text);
  });

  it('adds each other tab that fits in page order, and names the ones it leaves out', async () => {
    const page = pinOf(await askOn('worldEditorItem.scripts'));
    expect(headingsOf(page)).toEqual(['Scripts', 'Profile', 'Properties', 'Modifiers', 'Requirements', 'Placeholders']);
    expect(page.split('\n\n').at(-1)).toBe('Not shown here: Descriptions.');
    expect(page.length).toBeLessThanOrEqual(SECTION_CHAR_LIMIT);
  });

  it('sends the start of an open tab that does not fit, then the tabs that do', async () => {
    const page = pinOf(await askOn('worldEditorItem.descriptions'));
    expect(page.startsWith('# Sword\n\nItem\n\n### Descriptions\n\n**Player Description:** Chapter 0 of')).toBe(true);
    expect(page).not.toContain('Verse 79 of');
    expect(page.split('\n\n').at(-1)).toMatch(/^Not shown here: (?:.+, )?the rest of Descriptions(?:, .+)?\.$/);
    expect(page.length).toBeLessThanOrEqual(SECTION_CHAR_LIMIT);
  });

  describe('whose text has its own headings', () => {
    const paragraphs = (word: string, length: number) => `${word} `.repeat(Math.ceil(length / (word.length + 1))).trim();
    const story = (script: number) => sword({
      playerDescription: `Short intro.\n\n## Forge\n\n${paragraphs('ember', 2900)}\n\n## Curse\n\n${paragraphs('hex', 4200)}`, aiDescription: '',
      scripts: [{ id: 's1', timing: 'used', code: 'swing();\n'.repeat(script / 9) }],
    });

    it('names the tab whose later part it leaves out', async () => {
      const page = pinOf(await askOn('worldEditorItem.scripts', story(2500)));
      expect(page.startsWith('# Sword\n\nItem\n\n### Scripts\n')).toBe(true);
      expect(page).toContain('Short intro.');
      expect(page).not.toContain('hex');
      expect(page.split('\n\n').at(-1)).toBe('Not shown here: the rest of Descriptions.');
    });

    it('sends the parts of the open tab together, before any other tab', async () => {
      const page = pinOf(await askOn('worldEditorItem.descriptions', story(2500)));
      expect(page.startsWith('# Sword\n\nItem\n\n### Descriptions\n**Player Description:** Short intro.\n\n##### Forge\n\nember')).toBe(true);
      expect(page.indexOf('ember')).toBeLessThan(page.indexOf('### Profile'));
      expect(page.split('\n\n').at(-1)).toBe('Not shown here: the rest of Descriptions.');
      expect(page.length).toBeLessThanOrEqual(SECTION_CHAR_LIMIT);
    });
  });

  it('keeps the start of a page with no tabs, and says that some is missing', async () => {
    const tool: Tool = { id: 'lore', name: 'Lore', description: long('Verse', 200), params: [], handler: { kind: 'template', body: 'x' }, emptyResult: '', offeredTo: [] };
    const page = pinOf(await ask(THIS, {
      focus: focusOn('tool', tool), surface: editor('worldEditor.tools'), world: editorWorld(() => ({ ...sedge(), tools: [tool] })),
    }));
    expect(page.startsWith('# Lore\n\nWorld Tool')).toBe(true);
    expect(page).toContain('Verse 90 of');
    expect(page.split('\n\n').at(-1)).toBe('Not shown here: the rest of the page.');
    expect(page.length).toBeLessThanOrEqual(SECTION_CHAR_LIMIT);
  });

  it('starts at the top on a tab with no facts', async () => {
    expect(headingsOf(pinOf(await askOn('worldEditorItem.scripts', sword({ scripts: [] }))))[0]).toBe('Profile');
  });

  it('stays inside the size of one section when the open tab alone fills it', async () => {
    const page = pinOf(await askOn('worldEditorItem.scripts', sword({ scripts: [{ id: 's1', timing: 'used', code: 'swingTheSword();\n'.repeat(600) }, { id: 's2', timing: 'used', code: 'sheathe();' }] })));
    expect(page.startsWith('# Sword\n\nItem\n\n### Scripts\n')).toBe(true);
    expect(page).toContain('swingTheSword();');
    // The cut block leaves room for the one-line Modifiers tab.
    expect(headingsOf(page)).toEqual(['Scripts', 'Modifiers']);
    expect(page.split('\n\n').at(-1)).toBe('Not shown here: Profile, Descriptions, Properties, Requirements, the rest of Scripts, Placeholders.');
    expect(page.length).toBeLessThanOrEqual(SECTION_CHAR_LIMIT);
  });

  it('sends a left-out part the question finds, under the name of the item, and no part twice', async () => {
    const { worldSections, worldSources } = await askOn('worldEditorItem.scripts', sword(), 'What does Verse 79 of the sword say?');
    const verse = worldSections.filter((section) => section.includes('Verse 79 of'));
    expect(verse).toHaveLength(1);
    expect(verse[0]).toContain('\n# Sword\n\n### Descriptions\n');
    expect(worldSections.join().match(/swingTheSword/g)).toHaveLength(1);
    expect(worldSources.map((source) => source.id).filter((id) => id === 'sword')).toHaveLength(1);
  });

  describe('because of one long paragraph', () => {
    const run = (word: string, count: number) => Array.from({ length: count }, (_, at) => `${word}${at}`).join(' ');

    it('sends the start of the paragraph, and says that the rest of its tab is not shown', async () => {
      const page = pinOf(await askOn('worldEditorItem.descriptions', sword({ playerDescription: run('oak', 2000), aiDescription: '' })));
      expect(page).toContain('**Player Description:** oak0 oak1 oak2');
      expect(page).not.toContain('Cut for length');
      expect(page).toMatch(/Not shown here: (?:.+, )?the rest of Descriptions(?:, .+)?\.$/);
      expect(page.length).toBeLessThanOrEqual(SECTION_CHAR_LIMIT);
    });

    it('still adds the smaller tabs that fit after it', async () => {
      const page = pinOf(await askOn('worldEditorItem.descriptions', sword({ playerDescription: `It is old. ${run('oak', 2000)}`, aiDescription: '' })));
      expect(page).toContain('**Player Description:** It is old.');
      expect(headingsOf(page)).toEqual(['Descriptions', 'Profile', 'Properties', 'Modifiers', 'Requirements', 'Scripts', 'Placeholders']);
      expect(page).toMatch(/Not shown here: the rest of Descriptions\.$/);
    });
  });

  it('names no wiki page under a cut block of the item', async () => {
    const script = { id: 's1', name: 'Swing', timing: 'used' as const, code: 'swingTheSword();\n'.repeat(600) };
    const { message } = await askOn('worldEditorItem.scripts', sword({ scripts: [script] }));
    expect(message).toContain('*[Cut for length.]*');
    expect(message).not.toContain('wiki page');
  });

  it('goes whole in the editor’s order, with no closing line, while it fits', async () => {
    const page = pinOf(await askOn('worldEditorItem.scripts', sword({ aiDescription: '' })));
    expect(headingsOf(page)).toEqual(['Profile', 'Descriptions', 'Properties', 'Modifiers', 'Requirements', 'Scripts', 'Placeholders']);
    expect(page).not.toContain('Not shown here');
  });
});

describe('an open item with an awkward name', () => {
  it.each([['no name', ''], ['a name that reads like a split page', 'Spare Part 2 Seller'], ['a name that ends like one', 'Spare Part 2']])('is sent with %s', async (_, name) => {
    const odd: Entity = { ...mara, name };
    const { worldSections, done } = await ask(THIS, { ...MARA, focus: focusOn('entity', odd), world: editorWorld(() => sedge([odd, bram])) });
    expect(worldSections.at(-1)).toContain('A widow with a lantern.');
    expect(done.pin).toMatchObject({ id: 'mara' });
  });
});

describe('a question that sends no open item', () => {
  it.each([
    ['Read the World off', { readWorld: false }, {}],
    ['Use the Open Screen off', { openScreen: false }, {}],
    ['a Chat question', { intentClassifier: true }, { intent: 'Chat' }],
    ['a Create question', { intentClassifier: true, creation: true }, { intent: 'Create' }],
  ])('%s', async (_, settings, reply) => {
    const { message, done } = await ask(THIS, MARA, settings, reply);
    expect(message).not.toContain('A widow with a lantern.');
    expect(done.pin).toBeUndefined();
  });

  it('a library editor over the World Editor, whose draft shares its id with the world', async () => {
    const { message, done } = await ask(THIS, { ...MARA, surface: { ...MARA.surface, screen: 'worldEditor', dialog: 'entityEditor' } as Surface });
    expect(message).not.toContain('A widow with a lantern.');
    expect(done.pin).toBeUndefined();
  });

  it('names no unnamed item whose page stays home', async () => {
    const open = { focus: focusOn('dictionary', { id: 'pact', name: '' }), surface: editor('worldEditor.dictionary', 'worldEditorEntry.details') };
    expect((await ask(THIS, open)).message).toContain('of the dictionary entry ashen pact.');
    expect((await ask(THIS, open, { readWorld: false })).message).not.toContain('ashen pact');
  });
});
