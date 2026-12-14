// With no item open in the World Editor, a help request carries the names on the open tab: in the world block, never
// as a source, and only while the request reads the world.
import { describe, expect, it, vi } from 'vitest';
import { createDocsIndex } from '@/lib/docs/docsIndex';
import { blankItem } from '@/lib/items';
import type { Surface } from '@/lib/surface/surfaceRegistry';
import { sseReply, sseResponse, textSnapshot, textTarget } from '@/test/aiTextFixtures';
import { isIntentRequest, isPickRequest, NO_PICK, openWorld } from '@/test/helpFixtures';
import { focusOn } from './helpFocus';
import { askHelp, type HelpEvent, type HelpQuestion } from './helpSession';
import { helpSettingsOf, type HelpSettingsChange } from './helpSettings';
import type { OpenWorld } from './helpWorld';
import { isWorldSource } from './helpWorldSource';
import type { WorldIndexInput } from './worldKinds/worldLists';

const index = createDocsIndex({ pages: { Saving: '# Saving\n\nThe game writes a save file.\n' } });

const sedge = (): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [], locations: [], traits: [], entities: [], dictionaries: [],
  items: [blankItem('sword', 'Sword'), blankItem('rope', 'Rope')],
});

const editorWorld = (): OpenWorld => ({ ...openWorld(), lean: 'editor', world: sedge });
const ITEMS = { screen: 'mainMenu', dialog: 'worldEditor', tabs: ['worldEditor.items'] } as Surface;
const LINE = 'The Items tab lists these items: Sword, Rope.';
const QUESTION = 'What does the sword do?';
const NO_SEARCH = { keyword: false, aiPicks: false, semantic: false };

async function ask(over: Partial<HelpQuestion> = {}, settings: HelpSettingsChange = {}, intent = 'Help') {
  const answers = vi.fn(async (_url: string, _init: RequestInit) => sseResponse(sseReply('A sword and a rope.')));
  const fetchImpl = (async (url: string, init: RequestInit) => {
    if (isIntentRequest(init)) return sseResponse(sseReply(`Intent: ${intent}\nSecond ask: no`));
    return isPickRequest(init) ? sseResponse(sseReply(NO_PICK)) : answers(url, init);
  }) as unknown as typeof fetch;
  const events: HelpEvent[] = [];
  for await (const event of askHelp({
    question: QUESTION, settings: helpSettingsOf({ mascot: false, sources: { keyword: true, aiPicks: false, semantic: false }, ...settings }),
    snapshot: textSnapshot(textTarget()), index, world: editorWorld(), surface: ITEMS, fetchImpl, ...over,
  })) events.push(event);
  const body = answers.mock.calls[0][1].body as string;
  const message = (JSON.parse(body) as { messages: { content: string }[] }).messages.at(-1)!.content;
  const done = events.find((event): event is Extract<HelpEvent, { type: 'done' }> => event.type === 'done')!;
  return { message, done, block: /<world>[\s\S]*?<\/world>/.exec(message)?.[0] };
}

describe('the names on the open tab', () => {
  it('go in the world block, after its sections, and are no source', async () => {
    const { block, done } = await ask();
    expect(block).toMatch(new RegExp(`</section>\\n\\n${LINE.replace('.', '\\.')}\\n</world>$`));
    expect(done.pin).toBeUndefined();
    // The one world source is the section the search found: the names add none.
    expect(done.sources.filter(isWorldSource).map(({ id }) => id)).toEqual(['sword']);
  });

  it('go with every search source off', async () => {
    const { block, done } = await ask({}, { sources: NO_SEARCH });
    expect(block).toBe(`<world>\n${LINE}\n</world>`);
    expect(done.sources.filter(isWorldSource)).toEqual([]);
  });

  it('back an answer on a World question, and not on a Help question', async () => {
    // Neither the guide nor the world search finds a thing for it.
    const unknown = { question: 'Why is the sky blue?', surface: ITEMS };
    const settings = { intentClassifier: true };
    expect((await ask(unknown, settings, 'World')).done.flagged).toBe(false);
    expect((await ask(unknown, settings, 'Help')).done.flagged).toBe(true);
  });

  it('do not go while an item is open: its page does', async () => {
    const focus = focusOn('item', { id: 'sword', name: 'Sword' });
    const { message, done } = await ask({ focus, surface: { ...ITEMS, tabs: ['worldEditor.items', 'worldEditorItem.profile'] } as Surface });
    expect(message).not.toContain(LINE);
    expect(done.pin).toMatchObject({ worldKind: 'item', id: 'sword' });
  });

  it.each([
    ['Read the World is off', { readWorld: false }, 'Help'],
    ['Open Screen is off', { openScreen: false }, 'Help'],
    ['the Intent is Chat', { intentClassifier: true }, 'Chat'],
    ['the Intent is Create', { intentClassifier: true, creation: true }, 'Create'],
  ])('do not go while %s', async (_, settings, intent) => {
    expect((await ask({}, settings, intent)).message).not.toContain(LINE);
  });
});
