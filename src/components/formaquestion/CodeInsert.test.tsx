import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDocsIndex } from '@/lib/docs/docsIndex';
import { GENERAL_KNOWLEDGE_MARKER } from '@/lib/formaquestion/generalKnowledge';
import { registerScriptInsert } from '@/lib/formaquestion/scriptInsert';
import { sseReply } from '@/test/aiTextFixtures';
import { helpAi } from '@/test/helpAiFixture';
import { storeFramedWindow, stubHelpStream } from '@/test/helpFixtures';
import { renderAskPanel, sendQuestion } from '@/test/askPanelBench';
import type { HelpAi } from './useHelpAi';

const ai = vi.hoisted(() => ({ current: null as unknown as HelpAi }));
vi.mock('./useHelpAi', () => ({ useHelpAi: () => ai.current }));

const PAGES = {
  Stats: '# 📊 Stats\n\nA stat is a number.\n\n## How to Write Stat Code\n\n<!-- route: worldEditor.stats -->\n\n1. Open the **Code** tab.\n2. Type a script:\n\n```javascript\nreturn stats.hp + 1;\n```\n',
};
const index = createDocsIndex({ pages: PAGES, sidebar: '- [Stats](Stats)\n' });
const TWO_BLOCKS = [
  'Open the **Code** tab. Put this in **Before the AI**:',
  '```javascript before\nself.value = 2;\n```',
  'And this in **After the AI**:',
  '```javascript after\nreturn stats.hp - 1;\n```',
].join('\n\n');
const UNTAGGED = 'Open the **Code** tab. Use this:\n\n```javascript\nreturn 1;\n```';

const conversation = () => screen.getByRole('log', { name: 'Conversation' });
const insertButtons = () => within(conversation()).getAllByRole('button', { name: 'Insert' });

/** Asks one question, and waits for the answer to finish. */
async function ask(reply: string) {
  stubHelpStream(sseReply(reply));
  renderAskPanel(index);
  await sendQuestion('How do I write stat code?');
  await screen.findByRole('button', { name: 'Send' });
}

/** A stat panel as the bridge sees it. */
function openStat(statName = 'Warmth') {
  const insert = vi.fn();
  let unregister = () => {};
  act(() => { unregister = registerScriptInsert({ homeName: statName, insert }); });
  return { insert, close: () => act(() => unregister()) };
}

let closeStat: () => void = () => {};
beforeEach(() => {
  localStorage.clear();
  storeFramedWindow({ sourcesOpen: true });
  ai.current = helpAi({ requestSurface: vi.fn() });
});
afterEach(() => {
  closeStat();
  closeStat = () => {};
  cleanup();
  vi.unstubAllGlobals();
});

describe('Insert on a help answer', () => {
  it('shows only on js and javascript fences, in any case', async () => {
    const fences: [tag: string, script: boolean][] = [
      ['js', true], ['javascript', true], ['JS', true], ['JavaScript', true],
      ['', false], ['ts', false], ['yaml', false],
    ];
    await ask([...fences.map(([tag], at) => `\`\`\`${tag}\nblock${at}\n\`\`\``), '```entity\nentityBlock\n```'].join('\n\nNext:\n\n'));
    // An entity fence is a card, valid or not, and a card offers no Insert.
    const entityCard = within(conversation()).getByText('entityBlock').closest('[data-entity-card]');
    if (!(entityCard instanceof HTMLElement)) throw new Error('no card for "entity"');
    expect(within(entityCard).queryByRole('button', { name: /^Insert/ })).toBeNull();
    const shown = fences.map(([tag], at) => {
      const view = within(conversation()).getByText(`block${at}`).closest('[data-streamdown=code-block]')?.parentElement;
      if (!(view instanceof HTMLElement)) throw new Error(`no block for "${tag}"`);
      const buttons = within(view).getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent);
      return [tag, buttons.includes('Insert')];
    });
    expect(shown).toEqual(fences);
    expect(within(conversation()).getAllByRole('button', { name: 'Copy' })).toHaveLength(fences.length + 1);
  });

  it('is disabled with a reason while no stat panel is open, and Copy still shows', async () => {
    await ask(UNTAGGED);
    const insert = insertButtons()[0];
    expect(insert).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(insert);
    expect(screen.queryByText('Before the AI')).toBeNull();
    await userEvent.hover(insert);
    expect(await screen.findByText("Switch the World Editor to Advanced and open a stat's Scripts tab, a trait's Scripts tab or the world's Scripts tab")).toBeInTheDocument();
    expect(within(conversation()).getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  });

  it('opens a menu headed by the open stat with the five timings', async () => {
    const stat = openStat();
    closeStat = stat.close;
    await ask(UNTAGGED);
    await userEvent.click(insertButtons()[0]);
    const menu = await screen.findByRole('menu', { name: 'Insert into Warmth' });
    expect(menu).toHaveTextContent('Warmth');
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'At Game Start', 'Before the AI', 'During AI Output', 'After the AI', 'When a Trait Switches',
    ]);
    // An untagged fence preselects neither box.
    expect(within(menu).getAllByRole('menuitem').some((item) => item === document.activeElement)).toBe(false);
  });

  it('preselects the box the fence names, and each block inserts into its own box', async () => {
    const stat = openStat();
    closeStat = stat.close;
    await ask(TWO_BLOCKS);
    const [first, second] = insertButtons();

    await userEvent.click(first);
    let menu = await screen.findByRole('menu', { name: 'Insert into Warmth' });
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'Before the AI' })).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    expect(stat.insert).toHaveBeenLastCalledWith('before', 'self.value = 2;');

    await userEvent.click(second);
    menu = await screen.findByRole('menu', { name: 'Insert into Warmth' });
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'After the AI' })).toHaveFocus());
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'After the AI' }));
    expect(stat.insert).toHaveBeenLastCalledWith('after', 'return stats.hp - 1;');
    expect(stat.insert).toHaveBeenCalledTimes(2);
  });

  it('preselects the box a short, capitalized tag names', async () => {
    const stat = openStat();
    closeStat = stat.close;
    await ask('Use this:\n\n```JS after\nreturn 4;\n```');
    await userEvent.click(insertButtons()[0]);
    const menu = await screen.findByRole('menu', { name: 'Insert into Warmth' });
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'After the AI' })).toHaveFocus());
  });

  it('moves between the timings with the arrow keys, wrapping at the ends', async () => {
    const stat = openStat();
    closeStat = stat.close;
    await ask(UNTAGGED);
    await userEvent.click(insertButtons()[0]);
    const menu = await screen.findByRole('menu', { name: 'Insert into Warmth' });
    await userEvent.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'At Game Start' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'When a Trait Switches' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'At Game Start' })).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{Enter}');
    expect(stat.insert).toHaveBeenCalledExactlyOnceWith('switch', 'return 1;');
  });

  it.each([
    ['output', 'During AI Output'],
    ['start', 'At Game Start'],
    ['switch', 'When a Trait Switches'],
  ])('preselects the %s timing and inserts into it', async (tag, label) => {
    const stat = openStat();
    closeStat = stat.close;
    await ask(`Use this:\n\n\`\`\`javascript ${tag}\nreturn 7;\n\`\`\``);
    await userEvent.click(insertButtons()[0]);
    const menu = await screen.findByRole('menu', { name: 'Insert into Warmth' });
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: label })).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    expect(stat.insert).toHaveBeenCalledExactlyOnceWith(tag, 'return 7;');
  });

  it('drops a slot word the model put on the first line, and reads it as the tag', async () => {
    const stat = openStat();
    closeStat = stat.close;
    await ask('Use this:\n\n```javascript\nafter\nreturn 3;\n```');
    await userEvent.click(insertButtons()[0]);
    const menu = await screen.findByRole('menu', { name: 'Insert into Warmth' });
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'After the AI' })).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    expect(stat.insert).toHaveBeenCalledExactlyOnceWith('after', 'return 3;');
  });

  it('keeps Insert on a flagged answer, where Take Me There stays hidden', async () => {
    const stat = openStat();
    closeStat = stat.close;
    await ask(`${GENERAL_KNOWLEDGE_MARKER}\n${UNTAGGED}`);
    await within(conversation()).findByText(/not from the guide/);
    expect(insertButtons()[0]).not.toHaveAttribute('aria-disabled');
    expect(within(conversation()).queryByRole('button', { name: 'Take Me There' })).toBeNull();
  });

  it('disables Insert when the stat panel closes', async () => {
    const stat = openStat();
    await ask(UNTAGGED);
    expect(insertButtons()[0]).not.toHaveAttribute('aria-disabled');
    stat.close();
    expect(insertButtons()[0]).toHaveAttribute('aria-disabled', 'true');
  });
});
