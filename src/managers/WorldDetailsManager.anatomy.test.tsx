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
import { revealEditorChip } from '@/lib/editorFieldFocus';

/** A world prompt's Request Anatomy, over the real world store and the real preset. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('@/lib/useDanbooruTags', () => ({ useDanbooruTags: () => [] }));
vi.mock('react-toastify', async (load) => ({ ...await load<typeof import('react-toastify')>(), toast: { info: vi.fn() } }));

vi.mock('@/lib/editorFieldFocus', async (load) => ({ ...await load<typeof import('@/lib/editorFieldFocus')>(), revealEditorChip: vi.fn() }));

const row = { id: 'r1', kind: 'stat', statId: 'warmth', facet: 'value', amount: 5 } as const;
// Each cast stands for the fields that the panel does not read.
const warmth = { id: 'warmth', name: 'Warmth', type: 'number', value: 50, min: 0, max: 100 } as unknown as Stat;
const tonic = { id: 'tonic', name: 'Kelp Tonic', modifiers: [{ ...row, when: 'used' }] } as unknown as Item;
const mend: Skill = { id: 'mend', name: 'Mend', description: '', target: 'self', rows: [row] };

const tend: Skill = { ...mend, id: 'tend', name: 'Tend', rows: [{ ...row, statId: 'bloom' }] };

function Panel({ kind }: { kind: WorldPromptKind }) {
  const [place, setPlace] = useState<OverviewPlace>({ tab: 'prompts', kind });
  return <WorldDetailsManager place={place} onPlaceChange={setPlace} tabs={overviewPanelTabsFor(true)} />;
}

const openAnatomy = async (kind: WorldPromptKind, promptOverrides: Record<string, unknown> = {}, over: Partial<World> = {}) => {
  const base = panelWorld({});
  const bench = renderPanelBench(
    panelWorld({ worldOverview: { ...base.worldOverview, promptOverrides }, ...over }),
    'advanced', withEditorProviders(<Panel kind={kind} />),
  );
  fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Anatomy' }));
  return bench;
};
const preview = () => fireEvent.mouseDown(screen.getByRole('tab', { name: 'Preview' }));
const shown = () => document.body.textContent ?? '';
const run = (text: RegExp) => screen.getByText(text, { exact: false }).closest('[role="button"]')!;

beforeEach(() => { vi.mocked(toast.info).mockClear(); vi.mocked(revealEditorChip).mockClear(); });

describe('a world prompt’s Anatomy', () => {
  it.each([
    ['narration', 'systemPrompt'],
    ['choices', 'choicesPrompt'],
    ['statUpdates', 'statUpdatesPrompt'],
  ] as const)('draws the %s request with the text in the field, on or off', async (kind, field) => {
    const bench = await openAnatomy(kind, { [field]: 'HARBOR RULE one.', [`${field}Enabled`]: false });
    preview();
    expect(shown()).toContain('HARBOR RULE one.');
    expect(shown()).toContain('Not used until you check it above');

    act(() => bench.ctx().updateWorldOverview({ promptOverrides: { [field]: 'HARBOR RULE two.', [`${field}Enabled`]: true } }));
    expect(shown()).toContain('HARBOR RULE two.');
    expect(shown()).not.toContain('HARBOR RULE one.');
  });

  it('names the world’s own items and Skills in the effects chips, and follows an unsaved rename', async () => {
    const bench = await openAnatomy('statUpdates', {}, {
      stats: [warmth], items: [tonic], skills: [mend, tend],
      // Away from the opening, so the request asks nothing about Bloom.
      entities: [{ id: 'far', name: 'Old Reed', playerDescription: '', locations: ['fen'], stats: [{ ...warmth, id: 'bloom', name: 'Bloom' }] }],
    });
    preview();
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

  it('opens the world’s own prompt from a run of it', async () => {
    await openAnatomy('choices', { choicesPrompt: 'HARBOR RULE one.' });
    preview();
    fireEvent.click(run(/HARBOR RULE/));
    expect(screen.getByRole('tab', { name: 'Prompt' })).toHaveAttribute('aria-selected', 'true');
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('says where a run of the preset’s prompt comes from, and stays', async () => {
    await openAnatomy('choices');
    preview();
    const first = document.querySelector('[data-anatomy-run] [role="button"]')!;
    fireEvent.click(first);
    expect(toast.info).toHaveBeenCalledWith(expect.stringMatching(/^This text comes from the .+ preset\. Edit it in Settings → Prompts → Choices/));
    expect(screen.getByRole('tab', { name: 'Anatomy' })).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps one draw of a Placeholder in the world’s prompt across an unsaved edit', async () => {
    const tide = { id: 'p1', name: 'Tide', values: [{ id: 'v1', text: 'EBB' }, { id: 'v2', text: 'FLOOD' }] };
    const token = encodePlaceholderToken({ id: 'p1', mode: 'world', placementId: 'in-prompt' });
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const bench = await openAnatomy('choices', { choicesPrompt: `HARBOR RULE at ${token}.` }, { items: [tonic], placeholders: [tide] });
    preview();
    expect(shown()).toContain('HARBOR RULE at EBB.');

    // A second draw would now take the other value.
    random.mockReturnValue(0.99);
    act(() => bench.ctx().updateItem({ ...tonic, name: 'Salt Draught' }));
    expect(shown()).toContain('HARBOR RULE at EBB.');
    random.mockRestore();
  });

  it('reveals a chip of the world’s prompt in the field', async () => {
    await openAnatomy('choices', { choicesPrompt: 'HARBOR RULE <WORLD DESCRIPTION>' });
    const chip = screen.getAllByRole('button').find((el) => el.textContent === 'World')!;
    fireEvent.click(chip);
    expect(screen.getByRole('tab', { name: 'Prompt' })).toHaveAttribute('aria-selected', 'true');
    expect(revealEditorChip).toHaveBeenCalledWith('<WORLD DESCRIPTION>');
  });

  it('counts a blank prompt’s runs as the preset’s', async () => {
    await openAnatomy('choices', { choicesPrompt: '   ' });
    fireEvent.click(screen.getByRole('button', { name: 'Open the System Prompt' }));
    expect(toast.info).toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: 'Anatomy' })).toHaveAttribute('aria-selected', 'true');
  });
});
