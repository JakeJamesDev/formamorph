import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { toast } from 'react-toastify';
import { panelWorld, renderPanelBench, withEditorProviders } from '@/test/panelBench';
import type { Item, Skill, Stat, World } from '@/types';
import { overviewPanelTabsFor, type OverviewPlace } from '@/views/overviewPanelTabs';
import type { WorldPromptKind } from '@/lib/worldPrompt';
import WorldDetailsManager from './WorldDetailsManager';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { PROMPT_TEXT_DEFAULTS } from '@/components/game/GamePrompts';

/** The whole request around a world's prompt, over the real world store and the real preset. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('@/lib/useDanbooruTags', () => ({ useDanbooruTags: () => [] }));
vi.mock('react-toastify', async (load) => ({ ...await load<typeof import('react-toastify')>(), toast: { info: vi.fn() } }));

const row = { id: 'r1', kind: 'stat', statId: 'warmth', facet: 'value', amount: 5 } as const;
// Each cast stands for the fields that the panel does not read.
const warmth = { id: 'warmth', name: 'Warmth', type: 'number', value: 50, min: 0, max: 100 } as unknown as Stat;
const tonic = { id: 'tonic', name: 'Kelp Tonic', modifiers: [{ ...row, when: 'used' }] } as unknown as Item;
const mend: Skill = { id: 'mend', name: 'Mend', description: '', target: 'self', rows: [row] };

const tend: Skill = { ...mend, id: 'tend', name: 'Tend', rows: [{ ...row, statId: 'bloom' }] };

function Panel({ kind: first }: { kind: WorldPromptKind }) {
  const [place, setPlace] = useState<OverviewPlace>({ tab: 'prompts', kind: first });
  return <WorldDetailsManager place={place} onPlaceChange={setPlace} tabs={overviewPanelTabsFor(true)} />;
}

const openPrompt = async (kind: WorldPromptKind, promptOverrides: Record<string, unknown> = {}, over: Partial<World> = {}) => {
  const base = panelWorld({});
  const bench = renderPanelBench(
    panelWorld({ worldOverview: { ...base.worldOverview, promptOverrides }, ...over }),
    'advanced', withEditorProviders(<Panel kind={kind} />),
  );
  await screen.findByRole('button', { name: 'Show Whole Request' });
  return bench;
};
const toggle = () => screen.getByRole('button', { name: 'Show Whole Request' });
const openWhole = async (...args: Parameters<typeof openPrompt>) => {
  const bench = await openPrompt(...args);
  fireEvent.click(toggle());
  return bench;
};
const tab = (name: 'Edit' | 'Preview') => screen.getByRole('tab', { name });
const open = (name: 'Edit' | 'Preview') => fireEvent.mouseDown(tab(name));
const shown = () => document.body.textContent ?? '';
const parts = () => Array.from(document.querySelectorAll('[data-request-part]'));
const titles = () => parts().map((part) => part.querySelector('h3')?.textContent);
/** Whose text the world's card shows. */
const owner = () => parts()[0].querySelector('header > span')?.textContent;
/** The first chip of the field's insert strip. */
const insertChip = () => document.querySelector<HTMLButtonElement>('[data-editor-find-skip] button')!;
const editors = () => Array.from(document.querySelectorAll('[contenteditable="true"]'));

const PRESETS_KEY = 'FORMAMORPH_promptPresets';

beforeEach(() => {
  vi.mocked(toast.info).mockClear();
  localStorage.removeItem(PRESETS_KEY);
});

describe('a world prompt’s whole request', () => {
  it.each([
    ['narration', 'systemPrompt'],
    ['choices', 'choicesPrompt'],
    ['statUpdates', 'statUpdatesPrompt'],
  ] as const)('stands around the %s prompt with the text in the field, on or off', async (kind, field) => {
    const bench = await openWhole(kind, { [field]: 'HARBOR RULE one.', [`${field}Enabled`]: false });
    expect(titles()[0]).toBe('System Prompt');
    expect(titles()).toContain('User Message');
    // The world's card holds the field's one live editor.
    expect(editors()).toHaveLength(1);
    expect(parts()[0].contains(editors()[0])).toBe(true);
    open('Preview');
    expect(parts()[0].textContent).toContain('HARBOR RULE one.');
    expect(shown()).toContain('Not used until you check it above');

    act(() => bench.ctx().updateWorldOverview({ promptOverrides: { [field]: 'HARBOR RULE two.', [`${field}Enabled`]: true } }));
    expect(parts()[0].textContent).toContain('HARBOR RULE two.');
    expect(shown()).not.toContain('HARBOR RULE one.');
  });

  it('shows and hides with the button, and holds its state from kind to kind', async () => {
    await openPrompt('narration');
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    expect(parts()).toHaveLength(0);

    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    expect(parts().length).toBeGreaterThan(1);

    for (const name of [/^Choices, /, /^Stats?( Updates)?, /]) {
      fireEvent.click(screen.getByRole('button', { name }));
      expect(toggle()).toHaveAttribute('aria-pressed', 'true');
      expect(titles()[0]).toBe('System Prompt');
    }

    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    expect(parts()).toHaveLength(0);
  });

  it('saves an edit the same with the button on, and keeps it to undo after the button goes off and on', async () => {
    const stored = async (on: boolean) => {
      const bench = await openPrompt('choices', { choicesPrompt: 'HARBOR RULE one.' });
      if (on) fireEvent.click(toggle());
      await act(async () => { fireEvent.click(insertChip()); });
      return { bench, text: () => bench.ctx().worldOverview.promptOverrides?.choicesPrompt };
    };
    const off = await stored(false);
    const saved = off.text();
    expect(saved).toMatch(/HARBOR RULE one\.[\s\S]*<|<[\s\S]*HARBOR RULE one\./);
    off.bench.unmount();

    const on = await stored(true);
    expect(on.text()).toBe(saved);
    fireEvent.click(toggle());
    fireEvent.click(toggle());
    expect(on.text()).toBe(saved);
    const undo = screen.getByRole('button', { name: /^Undo/ });
    expect(undo).toBeEnabled();
    await act(async () => { fireEvent.mouseDown(undo); });
    expect(on.text()).toBe('HARBOR RULE one.');
  });

  it('opens Preview for a prompt without chips only while the button is on', async () => {
    await openPrompt('choices', { choicesPrompt: 'HARBOR RULE one.' });
    expect(tab('Preview')).toBeDisabled();

    fireEvent.click(toggle());
    open('Preview');
    expect(tab('Preview')).toHaveAttribute('aria-selected', 'true');
    expect(parts()[0].textContent).toContain('HARBOR RULE one.');

    // Off again, the field has no Preview to stay on.
    fireEvent.click(toggle());
    expect(tab('Edit')).toHaveAttribute('aria-selected', 'true');
  });

  it.each([
    ['the preset’s text', {}, /^From the preset ./, /^From the preset ./],
    ['a blank prompt', { choicesPrompt: '   ' }, /^This world's prompt$/, /^From the preset ./],
    ['its own text', { choicesPrompt: 'HARBOR RULE one.' }, /^This world's prompt$/, /^This world's prompt$/],
  ])('names whose text the world’s card shows, for %s', async (_case, overrides, edit, preview) => {
    await openWhole('choices', overrides);
    expect(owner()).toMatch(edit);
    open('Preview');
    expect(owner()).toMatch(preview);
  });

  it('names the active preset, and heads each message with its role', async () => {
    localStorage.setItem(PRESETS_KEY, JSON.stringify({
      activeId: 'mine', presets: [{ id: 'mine', name: 'Harbor Voice', style: 'markdown', values: PROMPT_TEXT_DEFAULTS }],
    }));
    await openWhole('narration');
    expect(owner()).toBe('From the preset Harbor Voice');
    expect(titles()).toEqual(expect.arrayContaining(['System Prompt', 'User Message', 'AI Message']));
  });

  it('shows a character’s own text, and rerolls the Placeholders in it and in their name', async () => {
    const tide = { id: 'p1', name: 'Tide', values: [{ id: 'v1', text: 'EBB' }, { id: 'v2', text: 'FLOOD' }] };
    const at = (placementId: string) => encodePlaceholderToken({ id: 'p1', mode: 'world', placementId });
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    await openWhole('narration', {}, {
      placeholders: [tide],
      entities: [{ id: 'resident', name: `Odd ${at('in-name')}`, playerDescription: '', aiDescription: `Mends nets at ${at('in-text')}.`, locations: ['harbor'] }],
    });
    open('Preview');
    expect(shown()).toContain('Mends nets at EBB.');
    expect(shown()).toContain('Odd EBB');

    random.mockReturnValue(0.99);
    fireEvent.click(screen.getByRole('button', { name: /^Reroll/ }));
    expect(shown()).toContain('Odd FLOOD');
    expect(shown()).toContain('Mends nets at FLOOD.');
    expect(shown()).not.toContain('EBB');
    random.mockRestore();
  });

  it('marks a chip the world leaves empty in the filled request', async () => {
    await openWhole('choices', { choicesPrompt: 'HARBOR RULE: <WORLD DESCRIPTION>' }, {
      worldOverview: { ...panelWorld({}).worldOverview, systemPrompt: '', promptOverrides: { choicesPrompt: 'HARBOR RULE: <WORLD DESCRIPTION>' } },
    });
    open('Preview');
    expect(parts()[0].querySelector('[role="img"]')).toHaveAccessibleName(expect.stringMatching(/./));
  });

  it('names the world’s own items and Skills in the effects chips, and follows an unsaved rename', async () => {
    const bench = await openWhole('statUpdates', {}, {
      stats: [warmth], items: [tonic], skills: [mend, tend],
      // Away from the opening, so the request asks nothing about Bloom.
      entities: [{ id: 'far', name: 'Old Reed', playerDescription: '', locations: ['fen'], stats: [{ ...warmth, id: 'bloom', name: 'Bloom' }] }],
    });
    // The stat calls ask for a JSON reply, and its shape comes last.
    expect(titles().at(-1)).toBe('JSON Reply Shape');
    open('Preview');
    expect(shown()).toContain('Kelp Tonic');
    expect(shown()).toContain('Mend');
    expect(shown()).toContain('Tend: ');
    expect(shown()).toContain('Bloom');
    // The example turn's own item and Skill stay out.
    expect(shown()).not.toContain('Brass Compass');
    expect(shown()).not.toContain('Steady the Boat');

    act(() => bench.ctx().updateItem({ ...tonic, name: 'Salt Draught' }));
    expect(shown()).toContain('Salt Draught');
    expect(shown()).not.toContain('Kelp Tonic');
  });

  it.each([
    ['a click', (el: Element) => fireEvent.click(el)],
    ['Enter', (el: Element) => fireEvent.keyDown(el, { key: 'Enter' })],
    ['Space', (el: Element) => fireEvent.keyDown(el, { key: ' ' })],
  ])('goes to Edit from a run of the world’s own prompt with %s', async (_how, press) => {
    await openWhole('choices', { choicesPrompt: 'HARBOR RULE one.' });
    open('Preview');
    // The card's header says whose text it is, so the run carries no source label of its own.
    expect(parts()[0].textContent!.match(/System Prompt/g)).toHaveLength(1);
    // A screen reader reads the run's own text, not its tip.
    press(screen.getByRole('button', { name: /HARBOR RULE/ }));
    expect(tab('Edit')).toHaveAttribute('aria-selected', 'true');
    expect(toast.info).not.toHaveBeenCalled();
  });

  it.each([
    ['no stored prompt', {}],
    ['a blank prompt', { choicesPrompt: '   ' }],
  ])('says where a run of the preset’s prompt comes from, and stays, with %s', async (_case, overrides) => {
    await openWhole('choices', overrides);
    open('Preview');
    fireEvent.click(parts()[0].querySelector('[role="button"]')!);
    expect(toast.info).toHaveBeenCalledWith(expect.stringMatching(/^This text comes from the .+ preset\. Edit it in Settings → Prompts → Choices/));
    expect(tab('Preview')).toHaveAttribute('aria-selected', 'true');
  });

  it('reads one draw of a Placeholder in every part and in the field, and Reroll moves them all', async () => {
    const tide = { id: 'p1', name: 'Tide', values: [{ id: 'v1', text: 'EBB' }, { id: 'v2', text: 'FLOOD' }] };
    const at = (placementId: string) => encodePlaceholderToken({ id: 'p1', mode: 'world', placementId });
    const base = panelWorld({});
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    // The Placeholder is in the prompt, in the world text its chip reads, and in a stat name the reply shape lists.
    const bench = await openWhole('statUpdates', {}, {
      items: [tonic], placeholders: [tide],
      worldOverview: { ...base.worldOverview, systemPrompt: `A harbor at ${at('in-world')}.`,
        promptOverrides: { statUpdatesPrompt: `HARBOR RULE at ${at('in-prompt')}. <WORLD DESCRIPTION>` } },
      stats: [{ ...warmth, name: `Warmth ${at('in-stat')}` }],
    });
    const drawn = (value: string, other: string) => {
      expect(parts()[0].textContent).toContain(`HARBOR RULE at ${value}.`);
      expect(parts()[0].textContent).toContain(`A harbor at ${value}.`);
      expect(parts().at(-1)!.textContent).toContain(`Warmth ${value}`);
      expect(shown()).not.toContain(other);
    };
    open('Preview');
    drawn('EBB', 'FLOOD');

    // A second draw would now take the other value. An unsaved edit elsewhere takes none.
    random.mockReturnValue(0.99);
    act(() => bench.ctx().updateItem({ ...tonic, name: 'Salt Draught' }));
    drawn('EBB', 'FLOOD');

    fireEvent.click(screen.getByRole('button', { name: /^Reroll/ }));
    drawn('FLOOD', 'EBB');

    // Off, the field's own Preview reads the same draw.
    fireEvent.click(toggle());
    open('Preview');
    expect(shown()).toContain('HARBOR RULE at FLOOD.');
    expect(shown()).not.toContain('EBB');
    random.mockRestore();
  });

  it('offers Reroll for a Placeholder that only another part reads, with the button on', async () => {
    const tide = { id: 'p1', name: 'Tide', values: [{ id: 'v1', text: 'EBB' }, { id: 'v2', text: 'FLOOD' }] };
    const named = `Warmth ${encodePlaceholderToken({ id: 'p1', mode: 'world', placementId: 'in-stat' })}`;
    const base = panelWorld({});
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    // The prompt has no chip, so only the JSON shape shows the Placeholder.
    await openWhole('statUpdates', {}, {
      placeholders: [tide], stats: [{ ...warmth, name: named }],
      worldOverview: { ...base.worldOverview, promptOverrides: { statUpdatesPrompt: 'HARBOR RULE.' } },
    });
    const reroll = () => screen.queryByRole('button', { name: /^Reroll/ });
    open('Preview');
    expect(parts().at(-1)!.textContent).toContain('Warmth EBB');

    random.mockReturnValue(0.99);
    fireEvent.click(reroll()!);
    expect(parts().at(-1)!.textContent).toContain('Warmth FLOOD');

    // Off, the field's own text has nothing to redraw.
    fireEvent.click(toggle());
    expect(reroll()).toBeNull();
    random.mockRestore();
  });
});
