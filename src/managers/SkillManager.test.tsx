import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { openSkillFieldsTab, renderSkillsTab, selectSkillRow, skillTreeRow, skillTreeRows } from '@/test/skillsTabBench';
import { panelWorld, renderPanelBench } from '@/test/panelBench';
import { useGameData } from '@/contexts/GameDataContext';
import { skillsInTabOrder } from '@/lib/skillGroupTree';
import { EntitySkillsField } from './EntitySkillsField';
import type { DragEndEvent } from '@dnd-kit/core';
import type { Effect, Entity, Skill, World } from '@/types';

/** The Skills tab's list and Skill panel, and an entity's own Skill list. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));

// jsdom has no layout, so a drop is played through the context's own `onDragEnd`.
const drops = vi.hoisted(() => ({ last: null as ((event: DragEndEvent) => void) | null }));
vi.mock('@/components/dnd/EditorDndContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/dnd/EditorDndContext')>();
  return {
    ...actual,
    EditorDndContext: (props: Parameters<typeof actual.EditorDndContext>[0]) => {
      drops.last = props.onDragEnd ?? null;
      return <actual.EditorDndContext {...props} />;
    },
  };
});

const hero = {
  id: 'hero', name: 'Hero', locations: [],
  stats: [{ id: 'vigor', name: 'Vigor', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [] }],
} as unknown as Entity;
const venom: Effect = { id: 'venom', name: 'Venom', description: '', tags: ['poison'], duration: { kind: 'permanent' }, modifiers: [] };
const heal: Skill = { id: 'heal', name: 'Heal', description: 'Closes wounds.', target: 'one', rows: [] };
const drain: Skill = {
  id: 'drain', name: 'Drain Life', description: '', aiDescription: 'A cold pull.', cost: { statId: 'vigor', amount: 4 }, cooldown: 2,
  requires: [{ all: [{ kind: 'stat', id: 'vigor', operator: '>=', value: 5, unit: 'raw' }] }],
  target: 'enemies', where: 'combat', successChance: 60,
  rows: [
    { id: 'hurt', kind: 'stat', statId: 'vigor', facet: 'value', amount: -8 },
    { id: 'mend', kind: 'stat', on: 'user', statId: 'vigor', facet: 'value', amount: 8 },
    { id: 'curse', kind: 'effect', effectId: 'venom', power: 2 },
    { id: 'cure', kind: 'removeEffects', on: 'user', pick: { kind: 'effect', effectId: 'venom' } },
    { id: 'cleanse', kind: 'removeEffects', pick: { kind: 'tag', tag: 'poison' } },
  ],
  scripts: [{ id: 's', timing: 'used', code: 'return 1;' }],
};
const world = (over: Partial<World> = {}): World => panelWorld({ entities: [hero], effects: [venom], ...over } as Partial<World>);
const openSkill = (skill: Skill, tab: string) => {
  const bench = renderSkillsTab(world({ skills: [skill] }), 'simple');
  selectSkillRow(skill.name);
  openSkillFieldsTab(tab);
  return () => bench.ctx().getWorldData().skills![0];
};
const pickOption = (label: string, option: string) => {
  act(() => { fireEvent.keyDown(screen.getByRole('combobox', { name: label }), { key: 'Enter' }); });
  fireEvent.keyDown(screen.getByRole('option', { name: option }), { key: 'Enter' });
};
const sentences = () => screen.queryAllByRole('paragraph').map((p) => p.textContent).filter((text) => text?.startsWith('On the '));

beforeEach(() => { localStorage.clear(); });

describe('the Skills list', () => {
  it('adds a Skill, selects it, and names each row’s target', () => {
    const { ctx } = renderSkillsTab(world({ skills: [drain] }), 'simple');
    expect(within(skillTreeRow('Drain Life')!).getByText('All Enemies')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add to Skills' }));
    expect(screen.queryByRole('button', { name: 'Add Group' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add Skill' }));
    expect(ctx().skills[1]).toMatchObject({ name: 'New Skill', target: 'one', rows: [] });
    expect(screen.getByLabelText('Name')).toHaveValue('New Skill');
  });

  it('adds a group in Advanced mode', () => {
    const { ctx } = renderSkillsTab(world(), 'advanced');
    fireEvent.change(screen.getByPlaceholderText('Filter Skills'), { target: { value: 'Dark Arts' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to Skills' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Group' }));
    expect(ctx().getWorldData().skillGroups).toEqual([expect.objectContaining({ name: 'Dark Arts', parentId: null })]);
  });

  it('duplicates a Skill right after it and selects the copy', () => {
    const { ctx } = renderSkillsTab(world({ skills: [heal, drain] }), 'simple');
    fireEvent.click(screen.getAllByRole('button', { name: 'Duplicate' })[0]);
    expect(ctx().skills.map((skill) => skill.name)).toEqual(['Heal', 'Heal (Copy)', 'Drain Life']);
    expect(screen.getByLabelText('Name')).toHaveValue('Heal (Copy)');
  });

  it('deletes a Skill, and the entity that has it loses it', () => {
    const { ctx } = renderSkillsTab(world({ skills: [heal, drain], entities: [{ ...hero, skills: ['heal', 'drain'] }] }), 'simple');
    selectSkillRow('Heal');
    fireEvent.click(within(skillTreeRow('Heal')!).getByRole('button', { name: 'Delete' }));
    expect(skillTreeRows()).toEqual([skillTreeRow('Drain Life')]);
    expect(ctx().entities[0].skills).toEqual(['drain']);
    expect(screen.queryByLabelText('Name')).toBeNull();
  });
});

describe('a drag in the Skills list', () => {
  it('moves a Skill to where it is dropped', () => {
    const { ctx } = renderSkillsTab(world({ skills: [heal, drain] }), 'simple');
    act(() => drops.last!({ active: { id: 'drain' }, over: { id: 'heal' } } as DragEndEvent));
    expect(skillsInTabOrder(ctx().skillGroups, ctx().skills).map((skill) => skill.id)).toEqual(['drain', 'heal']);
  });
});

describe('the Skill panel', () => {
  it('edits a script on the Scripts tab, which only Advanced mode has', () => {
    renderSkillsTab(world({ skills: [drain] }), 'simple');
    selectSkillRow('Drain Life');
    expect(screen.queryByRole('tab', { name: 'Scripts' })).not.toBeInTheDocument();
    cleanup();
    const bench = renderSkillsTab(world({ skills: [drain] }), 'advanced');
    selectSkillRow('Drain Life');
    openSkillFieldsTab('Scripts');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Script' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect('scripts' in bench.ctx().getWorldData().skills![0]).toBe(false);
  });

  it('writes the Profile fields, and drops an emptied AI Description', () => {
    const stored = openSkill(drain, 'Profile');
    fireEvent.change(screen.getByLabelText('Player-Facing Description'), { target: { value: 'Takes Vigor.' } });
    fireEvent.change(screen.getByLabelText('AI Description'), { target: { value: '' } });
    const { aiDescription: _ai, ...rest } = drain;
    expect(stored()).toStrictEqual({ ...rest, description: 'Takes Vigor.' });
  });

  it('sets a cost and a cooldown, and stores nothing for Free and None', () => {
    const stored = openSkill(heal, 'Use');
    pickOption('Cost Stat', 'Vigor');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount' }), { target: { value: '6' } });
    expect(stored().cost).toEqual({ statId: 'vigor', amount: 6 });
    // A cost is above 0.
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount' }), { target: { value: '-3' } });
    expect(stored().cost).toEqual({ statId: 'vigor', amount: 6 });
    pickOption('Cost Stat', 'Free');
    expect(stored()).toStrictEqual(heal);
  });

  it('names a cost’s deleted stat as a row does, not by its id', () => {
    openSkill({ ...heal, cost: { statId: 'gone', amount: 2 } }, 'Use');
    expect(screen.getByRole('combobox', { name: 'Cost Stat' })).toHaveTextContent(/^a stat$/);
  });

  it('sets the target and Where, and drops Where for Both', () => {
    const stored = openSkill(heal, 'Use');
    pickOption('Target', 'All Allies');
    const where = (name: string) => fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Where' })).getByRole('radio', { name }));
    where('Out of Combat');
    expect(stored()).toStrictEqual({ ...heal, target: 'allies', where: 'outOfCombat' });
    where('Both');
    expect(stored()).toStrictEqual({ ...heal, target: 'allies' });
  });

  it('lowers the success chance and drops the field at 100%', () => {
    const stored = openSkill({ ...heal, successChance: 99 }, 'Use');
    const slider = screen.getByRole('slider', { name: 'Success Chance' });
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(stored().successChance).toBe(98);
    fireEvent.keyDown(slider, { key: 'End' });
    expect(stored()).toStrictEqual(heal);
  });

  it('reads a Condition with no owner as the Skill’s user', () => {
    openSkill(drain, 'Use');
    expect(document.body.textContent).toContain("The user's Vigor is at least 5");
  });
});

describe('a Skill’s results', () => {
  it('reads each kind as a sentence led by whom it acts on, in the stored order', () => {
    openSkill(drain, 'Results');
    expect(sentences()).toMatchInlineSnapshot(`
      [
        "On the target, modify Vigor by -8.",
        "On the user, modify Vigor by +8.",
        "On the target, apply Venom at power 2 for the Effect's duration.",
        "On the user, remove Venom.",
        "On the target, remove every Effect tagged “poison”.",
      ]
    `);
  });

  it('switches a row between the target and the user', () => {
    const stored = openSkill({ ...drain, rows: [drain.rows[0]] }, 'Results');
    fireEvent.click(screen.getByText('On the target'));
    expect(stored().rows).toEqual([{ ...drain.rows[0], on: 'user' }]);
    fireEvent.click(screen.getByText('On the user'));
    expect(stored().rows).toStrictEqual([drain.rows[0]]);
  });

  it('offers the three kinds, and keeps each new row through the world file', () => {
    const stored = openSkill(heal, 'Results');
    const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Add a result…' }));
    openMenu();
    expect(screen.queryByRole('button', { name: /^Add (Trait|Body)$/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add Stat' }));
    for (const name of ['Add Effect', 'Remove Effects']) {
      openMenu();
      fireEvent.click(screen.getByRole('button', { name }));
    }
    expect(stored().rows).toEqual([
      expect.objectContaining({ kind: 'stat', facet: 'value' }),
      expect.objectContaining({ kind: 'effect', effectId: 'venom' }),
      expect.objectContaining({ kind: 'removeEffects', pick: { kind: 'effect', effectId: 'venom' } }),
    ]);
  });

  it('switches Remove Effects from one Effect to a tag', () => {
    const stored = openSkill({ ...drain, rows: [drain.rows[3]] }, 'Results');
    fireEvent.click(screen.getByText('Venom'));
    fireEvent.click(screen.getByText('poison'));
    expect(stored().rows).toEqual([{ ...drain.rows[3], pick: { kind: 'tag', tag: 'poison' } }]);
  });

  it('removes one row and keeps the rest', () => {
    const stored = openSkill({ ...drain, rows: drain.rows.slice(3) }, 'Results');
    fireEvent.click(screen.getAllByRole('button', { name: /^Remove / })[0]);
    expect(stored().rows).toEqual([drain.rows[4]]);
  });
});

describe('an entity’s Skills', () => {
  const Host = () => {
    const { entities, updateEntity } = useGameData();
    const entity = entities.find((e) => e.id === 'hero');
    return entity ? <EntitySkillsField entity={entity} onChange={updateEntity} /> : null;
  };
  const open = (skills: Skill[], held?: string[]) =>
    renderPanelBench(world({ skills, entities: [{ ...hero, ...(held && { skills: held }) }] }), 'simple', <Host />);

  it('adds a Skill the entity doesn’t have, in the order picked', () => {
    const { ctx } = open([heal, drain], ['drain']);
    act(() => { fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' }); });
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Heal']);
    fireEvent.keyDown(screen.getByRole('option', { name: 'Heal' }), { key: 'Enter' });
    expect(ctx().getWorldData().entities[0].skills).toEqual(['drain', 'heal']);
  });

  it('shows a Skill the world lacks as unknown, keeps its id, and lets the author remove it', () => {
    const { ctx } = open([heal], ['gone']);
    expect(ctx().getWorldData().entities[0].skills).toEqual(['gone']);
    fireEvent.click(within(screen.getByText('Unknown Skill').closest('li')!).getByRole('button'));
    expect(ctx().getWorldData().entities[0]).not.toHaveProperty('skills');
  });

  it('names the Skills tab in a world with no Skills', () => {
    open([]);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(document.body.textContent).toMatch(/Skills tab/);
  });
});

describe('a Skill’s Stat Terms', () => {
  const hit: Skill = {
    id: 'hit', name: 'Hit', description: '', target: 'enemies',
    rows: [
      { id: 'hurt', kind: 'stat', statId: 'vigor', facet: 'value', amount: -8 },
      { id: 'curse', kind: 'effect', effectId: 'venom' },
    ],
  };
  const openResults = (skill: Skill, mode: 'simple' | 'advanced' = 'simple') => {
    const bench = renderSkillsTab(world({ skills: [skill] }), mode);
    selectSkillRow(skill.name);
    openSkillFieldsTab('Results');
    return bench;
  };
  const popover = (part: 'Amount' | 'Power') => {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${part}: `) }));
    return within(screen.getByRole('dialog'));
  };
  const close = () => fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  const rowsOf = (bench: ReturnType<typeof openResults>) => bench.ctx().getWorldData().skills![0].rows;

  it.each(['simple', 'advanced'] as const)('adds, edits and removes a term on both row kinds in %s mode', (mode) => {
    const bench = openResults(hit, mode);
    for (const part of ['Amount', 'Power'] as const) {
      const editor = popover(part);
      pickOption('Add a stat…', 'Vigor');
      fireEvent.change(editor.getByRole('spinbutton', { name: 'Multiplier' }), { target: { value: '0.5' } });
      pickOption('Add a limit…', 'At Most');
      fireEvent.change(editor.getByRole('spinbutton', { name: 'At Most' }), { target: { value: '40' } });
      close();
    }
    fireEvent.click(popover('Amount').getByRole('button', { name: 'Change to: not rounded' }));
    close();
    expect(rowsOf(bench)).toMatchObject([
      { amount: 8, scale: { direction: 'lower', round: false, atMost: 40, terms: [{ statId: 'vigor', multiplier: 0.5 }] } },
      { power: 1, scale: { atMost: 40, terms: [{ statId: 'vigor', multiplier: 0.5 }] } },
    ]);
    for (const part of ['Amount', 'Power'] as const) {
      fireEvent.click(popover(part).getByRole('button', { name: "Remove user's Vigor" }));
      close();
    }
    expect(rowsOf(bench)).toEqual([hit.rows[0], { ...hit.rows[1], power: 1 }]);
  });

  it('says what lands only when the Skill can reach more than one target', () => {
    const scale = { direction: 'lower' as const, terms: [{ id: 'a', of: 'target' as const, statId: 'vigor', part: 'value' as const, multiplier: 1 }] };
    const onUser: Skill['rows'] = [{ id: 'hurt', kind: 'stat', on: 'user', statId: 'vigor', facet: 'value', amount: 8, scale }];
    openResults({ ...hit, rows: onUser });
    expect(sentences()[0]).toMatch(/ for each target\.$/);
    cleanup();
    openResults({ ...hit, target: 'one', rows: onUser });
    expect(sentences()[0]).not.toContain('for each target');
  });

  it('keeps a term whose stat is deleted, and shows it as broken', () => {
    const scale = { direction: 'lower' as const, terms: [{ id: 'a', of: 'user' as const, statId: 'vigor', part: 'value' as const, multiplier: 1 }] };
    const bench = openResults({ ...hit, rows: [{ id: 'hurt', kind: 'stat', statId: 'vigor', facet: 'value', amount: 8, scale }] });
    act(() => { bench.ctx().updateEntity({ ...hero, stats: [] }); });
    expect(rowsOf(bench)).toMatchObject([{ scale }]);
    expect(sentences()[0]).toContain('unknown stat');
  });
});
