import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDocsIndex } from '@/lib/docs/docsIndex';
import { helpWorld, type OpenWorld } from '@/lib/formaquestion/helpWorld';
import type { WorldIndexInput } from '@/lib/formaquestion/worldKinds/worldLists';
import { openSseReply, sseFrame, sseReply } from '@/test/aiTextFixtures';
import { helpAi } from '@/test/helpAiFixture';
import { openWorld, storeFramedWindow, stubHelpStream } from '@/test/helpFixtures';
import { renderAskPanel, sendQuestion } from '@/test/askPanelBench';
import type { Entity } from '@/types';
import type { HelpAi } from './useHelpAi';

const ai = vi.hoisted(() => ({ current: null as unknown as HelpAi }));
vi.mock('./useHelpAi', () => ({ useHelpAi: () => ai.current }));

/** The help window's side of entity blocks: the card, Add and its tips. */

const index = createDocsIndex({ pages: { Entities: '# Entities\n\nAn entity.\n' }, sidebar: '- [Entities](Entities)\n' });

const GUARD = '```entity\nName: Maren Holt\nAI Description: A gate guard who knows every face in town.\nShe never takes a bribe.\n```';
const REPLY = `Here is a guard:\n\n${GUARD}`;

const conversation = () => screen.getByRole('log', { name: 'Conversation' });
const card = (name: string) => within(conversation()).getByRole('group', { name: `Entity: ${name}` });
const addButton = (name: string) => within(card(name)).getByRole('button', { name: 'Add' });

const openAsk = () => { renderAskPanel(index); };

/** Asks one question and waits for its answer to finish. */
async function ask(question = 'Make me a gate guard.') {
  await sendQuestion(question);
  await screen.findByRole('button', { name: 'Send' });
}

const world = (entities: Entity[] = []): WorldIndexInput => ({
  worldOverview: { name: 'Sedge', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '', tags: [] },
  stats: [], locations: [], traits: [], items: [], dictionaries: [], entities,
});

/** A World Editor as the registry sees it. */
function openEditor(entities: Entity[] = []) {
  const addEntity = vi.fn((draft: { name: string; aiDescription: string }) => {
    entities.push({ id: `added-${entities.length}`, playerDescription: '', ...draft });
  });
  const editor: OpenWorld = { ...openWorld(), lean: 'editor', world: () => world(entities), addEntity };
  let unregister = () => {};
  act(() => { unregister = helpWorld.register(editor); });
  closeEditor = () => act(() => unregister());
  return addEntity;
}

let closeEditor: () => void = () => {};
beforeEach(() => {
  localStorage.clear();
  storeFramedWindow();
  ai.current = helpAi({ requestSurface: vi.fn() });
});
afterEach(() => {
  closeEditor();
  closeEditor = () => {};
  cleanup();
  vi.unstubAllGlobals();
});

describe('an entity block in an answer', () => {
  it('shows as a card with the name, the AI description, Copy and Add', async () => {
    stubHelpStream(sseReply(REPLY));
    openEditor();
    openAsk();
    await ask();
    const shown = card('Maren Holt');
    expect(shown).toHaveTextContent('A gate guard who knows every face in town.');
    expect(shown).toHaveTextContent('She never takes a bribe.');
    expect(within(shown).getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    expect(addButton('Maren Holt')).not.toHaveAttribute('aria-disabled');
    expect(conversation().querySelector('pre')).toBeNull();
  });

  it('shows every block of a reply as its own card', async () => {
    stubHelpStream(sseReply(`${REPLY}\n\nAnd a merchant:\n\n\`\`\`entity\nName: Pell\nAI Description: A salt merchant.\n\`\`\``));
    openAsk();
    await ask();
    expect(card('Maren Holt')).toBeInTheDocument();
    expect(card('Pell')).toBeInTheDocument();
  });

  it('shows an invalid block as a card with Copy and Add off, and no code view', async () => {
    stubHelpStream(sseReply('Here:\n\n```entity\nAI Description: A guard with no name.\n```'));
    openEditor();
    openAsk();
    await ask();
    const shown = within(conversation()).getByRole('group', { name: 'Entity' });
    expect(shown).toHaveTextContent('A guard with no name.');
    expect(within(shown).getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    expect(within(shown).getByRole('button', { name: 'Add' })).toHaveAttribute('aria-disabled', 'true');
    expect(within(conversation()).queryByRole('button', { name: /^Insert/ })).toBeNull();
    expect(conversation().querySelector('pre')).toBeNull();
  });

  it('shows a block that is still arriving as a card with Add off', async () => {
    const reply = openSseReply([sseFrame({ content: 'Here is a guard:\n\n```entity\nName: Maren Holt\nAI Description: A gate guard' })]);
    stubHelpStream(reply.respond);
    openEditor();
    openAsk();
    await sendQuestion('Make me a gate guard.');
    const shown = await within(conversation()).findByRole('group', { name: 'Entity: Maren Holt' });
    expect(shown).toHaveTextContent('A gate guard');
    expect(addButton('Maren Holt')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
  });
});

describe('Add on an entity card', () => {
  it('is disabled with its reason when no World Editor is open', async () => {
    stubHelpStream(sseReply(REPLY));
    openAsk();
    await ask();
    const add = addButton('Maren Holt');
    expect(add).toHaveAttribute('aria-disabled', 'true');
    await userEvent.hover(add);
    expect(await screen.findByText('Open the World Editor to add this entity')).toBeInTheDocument();
  });

  it('is disabled in game, which registers no Add', async () => {
    stubHelpStream(sseReply(REPLY));
    let unregister = () => {};
    act(() => { unregister = helpWorld.register(openWorld()); });
    closeEditor = () => act(() => unregister());
    openAsk();
    await ask();
    expect(addButton('Maren Holt')).toHaveAttribute('aria-disabled', 'true');
  });

  it("hands the block's name and AI description to the open World Editor", async () => {
    stubHelpStream(sseReply(REPLY));
    const addEntity = openEditor();
    openAsk();
    await ask();
    await userEvent.click(addButton('Maren Holt'));
    expect(addEntity).toHaveBeenCalledWith({ name: 'Maren Holt', aiDescription: 'A gate guard who knows every face in town.\nShe never takes a bribe.' });
  });

  it('warns when the world has the name, in any case, and still adds', async () => {
    stubHelpStream(sseReply(REPLY));
    const addEntity = openEditor([{ id: 'm', name: 'maren holt', playerDescription: '', aiDescription: '' }]);
    openAsk();
    await ask();
    expect(within(card('Maren Holt')).getByRole('img', { name: 'Your world already has an entity named Maren Holt' })).toBeInTheDocument();
    await userEvent.hover(addButton('Maren Holt'));
    expect(await screen.findByText('Your world already has an entity named Maren Holt')).toBeInTheDocument();
    await userEvent.click(addButton('Maren Holt'));
    expect(addEntity).toHaveBeenCalledTimes(1);
  });

  it('warns once its own Add put the name in the world', async () => {
    stubHelpStream(sseReply(REPLY));
    openEditor();
    openAsk();
    await ask();
    expect(within(card('Maren Holt')).queryByRole('img')).toBeNull();
    await userEvent.click(addButton('Maren Holt'));
    expect(within(card('Maren Holt')).getByRole('img', { name: 'Your world already has an entity named Maren Holt' })).toBeInTheDocument();
  });

  it.each([
    ['no Name', 'AI Description: A guard with no name.', 'This entity has no name'],
    ['no AI Description', 'Name: Maren Holt', 'This entity has no AI description'],
    ['two Names', 'Name: Maren Holt\nName: Pell Ashby\nAI Description: Two guards.', 'This entity has two names'],
  ])('is off on a block with %s, and its tip names the problem', async (_problem, body, tip) => {
    stubHelpStream(sseReply(`Here:\n\n\`\`\`entity\n${body}\n\`\`\``));
    const addEntity = openEditor();
    openAsk();
    await ask();
    const add = within(conversation()).getByRole('button', { name: 'Add' });
    expect(add).toHaveAttribute('aria-disabled', 'true');
    await userEvent.hover(add);
    expect(await screen.findByText(tip)).toBeInTheDocument();
    await userEvent.click(add);
    expect(addEntity).not.toHaveBeenCalled();
  });

  it("names the block's problem, not the missing World Editor, when both apply", async () => {
    stubHelpStream(sseReply('Here:\n\n```entity\nAI Description: A guard with no name.\n```'));
    openAsk();
    await ask();
    await userEvent.hover(within(conversation()).getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('This entity has no name')).toBeInTheDocument();
    expect(screen.queryByText('Open the World Editor to add this entity')).toBeNull();
  });

  it('names only the first problem: no Name or two Names before no AI Description', async () => {
    stubHelpStream(sseReply('Empty:\n\n```entity\n\n```\n\nTwo:\n\n```entity\nName: Maren Holt\nName: Pell Ashby\n```'));
    openEditor();
    openAsk();
    await ask();
    const [empty, twoNames] = within(conversation()).getAllByRole('button', { name: 'Add' });
    await userEvent.hover(empty);
    expect(await screen.findByText('This entity has no name')).toBeInTheDocument();
    expect(screen.queryByText('This entity has no AI description')).toBeNull();
    await userEvent.unhover(empty);
    await userEvent.hover(twoNames);
    expect(await screen.findByText('This entity has two names')).toBeInTheDocument();
    expect(screen.queryByText('This entity has no AI description')).toBeNull();
  });

  it('shows no warning for a new name', async () => {
    stubHelpStream(sseReply(REPLY));
    openEditor([{ id: 'p', name: 'Pell', playerDescription: '', aiDescription: '' }]);
    openAsk();
    await ask();
    expect(within(card('Maren Holt')).queryByRole('img')).toBeNull();
  });
});
