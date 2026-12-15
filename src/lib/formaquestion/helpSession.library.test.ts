// A library editor's draft goes with a question as a one-item world: its page is pinned like the World Editor's
// open item, the one-item line names it, and nothing offers to add an entity to it.
import { describe, expect, it, vi } from 'vitest';
import { createDocsIndex } from '@/lib/docs/docsIndex';
import type { Surface } from '@/lib/surface/surfaceRegistry';
import { sseReply, sseResponse, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import { isIntentRequest, isPickRequest, NO_PICK, openWorld } from '@/test/helpFixtures';
import type { Dictionary, Entity } from '@/types';
import { ENTITY_RIDER } from './entityBlock';
import { focusOn, type HelpFocus } from './helpFocus';
import { CREATE_REFUSAL_RIDER } from './helpIntent';
import { DEFAULT_HELP_PRESET_ID, duplicateHelpPreset, editHelpPrompt, EMPTY_HELP_PRESET_STORE } from './helpPresets';
import { askHelp, type HelpEvent, type HelpQuestion } from './helpSession';
import { helpSettingsOf, type HelpSettingsChange } from './helpSettings';
import type { OpenWorld } from './helpWorld';
import { DEFAULT_WORLD_EDITOR_RULES, LIBRARY_ITEM_LAST_LINE, LIBRARY_ITEM_LINE } from './helpWorldRules';
import { isWorldSource } from './helpWorldSource';
import { libraryWorldOf, type LibraryItem } from './libraryWorld';

const index = createDocsIndex({ pages: { Entities: '# Entities\n\nAn entity is a character the narrator plays.\n' } });

const mara: Entity = {
  id: 'mara', name: 'Mara', playerDescription: 'A widow with a lantern.',
  stats: [{ id: 'rage', name: 'Rage', type: 'number', description: 'How angry she is.', min: 0, max: 100, value: 10, regen: 0, descriptors: [] }],
  traits: [{ id: 'calm', name: 'Calm', playerDescription: 'Keeps her head in a storm.', modifiers: [] }],
};
const lore: Dictionary = { id: 'lore', name: 'Lore', description: 'Tales of the fen.', entries: [{ id: 'pact', name: '', key: ['ashen pact'], value: 'An oath sworn in smoke.' }] };

const libraryWorld = (item: LibraryItem): OpenWorld => {
  const world = libraryWorldOf(item);
  return { ...openWorld(), lean: 'editor', library: true, world: () => world };
};
const ENTITY_WORLD = libraryWorld({ kind: 'entity', entity: mara });
const BOOK_WORLD = libraryWorld({ kind: 'dictionary', book: lore });

const entityEditor = (...tabs: string[]): Surface => ({ screen: 'worldEditor', dialog: 'entityEditor', tabs }) as Surface;
const dictionaryEditor = (...tabs: string[]): Surface => ({ screen: 'mainMenu', dialog: 'dictionaryEditor', tabs }) as Surface;

interface Open { focus: HelpFocus; surface: Surface; world: OpenWorld }
const MARA: Open = { focus: focusOn('entity', mara), surface: entityEditor('entityEditor.entity', 'entityEditorEntity.profile'), world: ENTITY_WORLD };

const THIS = 'What does this do?';
const WORLD_EDITOR_LINE = DEFAULT_WORLD_EDITOR_RULES.split('\n', 1)[0];

async function ask(open: Open, settings: HelpSettingsChange = {}, { intent = 'Help', over = {} }: { intent?: string; over?: Partial<HelpQuestion> } = {}) {
  const answers = vi.fn(async (_url: string, _init: RequestInit) => sseResponse(sseReply('It does that.')));
  const fetchImpl = (async (url: string, init: RequestInit) => {
    if (isIntentRequest(init)) return sseResponse(sseReply(`Intent: ${intent}\nSecond ask: no`));
    return isPickRequest(init) ? sseResponse(sseReply(NO_PICK)) : answers(url, init);
  }) as unknown as typeof fetch;
  const events: HelpEvent[] = [];
  for await (const event of askHelp({
    question: THIS, settings: helpSettingsOf({ mascot: false, sources: { keyword: false, aiPicks: false, semantic: false }, ...settings }),
    snapshot: textSnapshot(textTarget()), index, fetchImpl, ...open, ...over,
  })) events.push(event);
  const message = (JSON.parse(answers.mock.calls[0][1].body as string) as { messages: { content: string }[] }).messages.at(-1)!.content;
  const done = events.find((event): event is Extract<HelpEvent, { type: 'done' }> => event.type === 'done')!;
  return { message, done, worldSources: done.sources.filter(isWorldSource), calls: answers.mock.calls.length };
}

describe('a question asked in a library editor', () => {
  it.each([
    ['the entity, on its Entity tab', MARA, 'mara', 'A widow with a lantern.'],
    // The draft is the open item on a tab with no panel of its own.
    ['the entity, on its Stats tab with no stat open', { ...MARA, surface: entityEditor('entityEditor.stats') }, 'mara', 'A widow with a lantern.'],
    ['an entity\'s own stat', { ...MARA, focus: focusOn('stat', { id: 'rage', name: 'Rage' }), surface: entityEditor('entityEditor.stats', 'worldEditorStat.details') }, 'rage', 'How angry she is.'],
    ['an entity\'s own trait', { ...MARA, focus: focusOn('trait', { id: 'calm', name: 'Calm' }), surface: entityEditor('entityEditor.traits', 'worldEditorTrait.details') }, 'calm', 'Keeps her head in a storm.'],
    ['the book, on its Overview tab', { focus: focusOn('book', lore), surface: dictionaryEditor('dictionaryEditor.overview'), world: BOOK_WORLD }, 'lore', 'Tales of the fen.'],
    ['an open book entry', { focus: focusOn('dictionary', { id: 'pact', name: '' }), surface: dictionaryEditor('dictionaryEditor.dictionary', 'dictionaryEditorEntry.details'), world: BOOK_WORLD }, 'pact', 'An oath sworn in smoke.'],
  ] as const)('pins the page of %s and names it as a source', async (_, open, id, fact) => {
    const { message, done, worldSources } = await ask(open);
    expect(message).toContain(fact);
    expect(done.pin).toMatchObject({ id });
    expect(worldSources.map((source) => source.id)).toContain(id);
  });

  it.each([
    ['entityEditor.traits', 'Traits'],
    ['entityEditor.stats', 'Stats'],
    ['entityEditor.placeholders', 'Placeholders'],
  ])('starts a page too long for one section with the part of the open tab %s', async (tab, heading) => {
    const long = { ...mara, playerDescription: Array.from({ length: 200 }, (_, at) => `Line ${at} of a long account of the widow.`).join('\n\n') };
    const { message } = await ask({ ...MARA, focus: focusOn('entity', long), surface: entityEditor(tab), world: libraryWorld({ kind: 'entity', entity: long }) });
    expect(message).toContain(`# Mara\n\nEntity\n\n### ${heading}\n`);
  });

  it('sends the one-item line in place of the World Editor line', async () => {
    const { message } = await ask(MARA);
    expect(message).toContain(LIBRARY_ITEM_LINE);
    expect(message).not.toContain(WORLD_EDITOR_LINE);
    expect(message).toContain(DEFAULT_WORLD_EDITOR_RULES.slice(WORLD_EDITOR_LINE.length));
  });

  it('ends edited rules with the app\'s line, which decides', async () => {
    const copy = duplicateHelpPreset(EMPTY_HELP_PRESET_STORE, DEFAULT_HELP_PRESET_ID, 'p-1', 'Mine');
    const { message } = await ask(MARA, { presets: editHelpPrompt(copy, 'p-1', 'worldEditor', `${WORLD_EDITOR_LINE}\n\nKeep it short.`) });
    expect(message.endsWith(`Keep it short.\n\n${LIBRARY_ITEM_LAST_LINE}`)).toBe(true);
    expect(message).not.toContain(`${LIBRARY_ITEM_LINE}\n`);
  });

  it('refuses Create, since a library editor cannot take a new entity', async () => {
    const { message } = await ask(MARA, { intentClassifier: true, creation: true }, { intent: 'Create' });
    expect(message).toContain(CREATE_REFUSAL_RIDER);
    expect(message).not.toContain(ENTITY_RIDER);
  });

  it('never offers to add an entity when no Intent is read', async () => {
    expect((await ask(MARA, { creation: true })).message).not.toContain(ENTITY_RIDER);
  });

  it('sends none of the item with Read the World off', async () => {
    const { message, done } = await ask(MARA, { readWorld: false });
    expect(message).not.toContain('A widow with a lantern.');
    expect(message).not.toContain(LIBRARY_ITEM_LINE);
    expect(done.pin).toBeUndefined();
  });

  it('reads no draft under the World Editor surface, where the World Editor world is read', async () => {
    const { message, done } = await ask({ ...MARA, surface: { screen: 'mainMenu', dialog: 'worldEditor', tabs: ['worldEditor.entities', 'worldEditorEntity.profile'] } as Surface });
    expect(message).not.toContain('A widow with a lantern.');
    expect(done.pin).toBeUndefined();
  });
});
