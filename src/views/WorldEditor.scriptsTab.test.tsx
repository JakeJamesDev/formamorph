import { describe, it, expect, vi, beforeEach } from 'vitest';
import { selectRowOf } from '@/test/selectRow';
import { TREE_INDENT } from '@/components/EditorRow';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { benchEditorWorld, openEditorTab, renderWorldEditorBench, shownEditorTab } from '@/test/worldEditorBench';
import { frames } from '@/test/landing';
import { LANDING_PULSE_CLASS, landingTarget } from '@/lib/landingPulse';
import { SCRIPT_TIMING_LABEL } from '@/lib/scripts';
import type { SortableTreeAdapter } from '@/managers/SortableTree';
import type { CodeCardNavigation } from '@/lib/codeCardNavigation';
import { scriptInsertTarget } from '@/lib/formaquestion/scriptInsert';
import { blankItem } from '@/lib/items';
import type { Effect, World } from '@/types';

/**
 * The World Editor's Scripts tab, driven through the real editor: every script under its timing in run order,
 * a drag within a timing, a refused drag across timings, one box edited from either place, and a world script
 * added from the tab, each one undone.
 */

vi.mock('../services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/lib/jsonFileWorkerUtils', () => ({
  serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn(),
}));

vi.mock('react-toastify', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

// The real editor arrives on its own chunk with CodeMirror; a plain box that names itself and writes back stands in.
// Each box's Find All Uses navigation is kept by its label.
const navigations = new Map<string, CodeCardNavigation | undefined>();
vi.mock('@/components/prompt/CodeArea', () => ({
  CodeArea: (props: { value: string; ariaLabel: string; onChange: (value: string) => void; owner?: unknown; navigation?: CodeCardNavigation; autoFocus?: boolean }) => {
    navigations.set(props.ariaLabel, props.navigation);
    return (
      <textarea
        aria-label={props.ariaLabel} value={props.value} onChange={(e) => props.onChange(e.target.value)}
        data-owner={JSON.stringify(props.owner ?? null)} autoFocus={props.autoFocus}
      />
    );
  },
}));

// The tree's drop is driven through its adapter: jsdom has no layout for a pointer drag to land anywhere.
let tree: SortableTreeAdapter<{ id: string; depth: number }> | null = null;
let eachTurnTree: SortableTreeAdapter<{ id: string; depth: number }> | null = null;
let itemsTree: SortableTreeAdapter<{ id: string; depth: number }> | null = null;
vi.mock('@/managers/SortableTree', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/managers/SortableTree')>();
  return {
    ...actual,
    SortableTree: (props: Parameters<typeof actual.SortableTree<{ id: string; depth: number }>>[0]) => {
      const rows = props.adapter.getVisible(new Set());
      if (rows.some((row) => row.id.startsWith('timing:'))) tree = props.adapter;
      if (rows.length && rows.every((row) => row.id.startsWith('effect/'))) eachTurnTree = props.adapter;
      if (rows.some((row) => row.id.startsWith('itemTiming:'))) itemsTree = props.adapter;
      return <actual.SortableTree {...props} />;
    },
  };
});

const stat = (id: string, name: string, extra: object = {}) =>
  ({ id, name, type: 'number', description: '', min: 0, max: 10, value: 4, regen: 0, descriptors: [], ...extra });

const WORLD: World = benchEditorWorld({
  scripts: [{ id: 'weather', timing: 'after', code: 'stats.Warmth.value = 2;' }],
  stats: [
    stat('warmth', 'Warmth', {
      scripts: [{ id: 'w-after', timing: 'after', code: 'return 4;' }, { id: 'w-before', timing: 'before', code: 'return 1;' }],
    }),
  ],
  traits: [{ id: 'brave', name: 'Brave', modifiers: [], scripts: [{ id: 'b-after', timing: 'after', code: 'stats.Warmth.value = 3;' }] }],
  entities: [{
    id: 'resident', name: 'Odd Wick', locations: ['harbor'],
    stats: [stat('rage', 'Rage', { scripts: [{ id: 'r-after', timing: 'after', code: 'owner.stats.Rage.value = 1;', name: 'Temper' }] })],
  }],
} as Partial<World>);

const effect = (id: string, name: string, extra: Partial<Effect> = {}): Effect =>
  ({ id, name, description: '', duration: { kind: 'permanent' }, modifiers: [], ...extra });
// Venom sits above Calm on the Effects tab, though the world stores it second.
const HOMES_WORLD: World = benchEditorWorld({
  ...WORLD,
  items: [
    { ...blankItem('sword', 'Sword'), scripts: [
      { id: 'swing', name: 'Swing', timing: 'used', code: 'return 1;' },
      { id: 'sword-on', timing: 'equipped', code: 'return 2;' },
    ] },
    { ...blankItem('tonic', 'Tonic'), scripts: [{ id: 'sip', timing: 'used', code: 'return 3;' }] },
  ],
  effects: [
    effect('calm', 'Calm', { order: 1, scripts: [{ id: 'hush', timing: 'eachTurn', code: 'return 4;' }] }),
    effect('venom', 'Venom', { order: 0, scripts: [{ id: 'tick', timing: 'eachTurn', code: 'return 5;' }] }),
  ],
  tools: [{
    id: 'surf', name: 'surf', description: 'Rides the tide.', params: [], emptyResult: '{}', offeredTo: ['narration'],
    handler: { kind: 'script', timing: 'after', code: 'return 6;' },
  }],
} as Partial<World>);

const rowKey = (label: string) => tree!.getVisible(new Set()).find((row) => {
  const spec = tree!.rowSpec(row, () => {});
  return typeof spec.label !== 'string' && (spec.label as { props?: { text?: string } }).props?.text === label;
})!.id;

const openScripts = () => openEditorTab(/^Scripts/);
const selectRow = (label: string) => selectRowOf(screen.getAllByText(label).find((el) => !el.closest('[role="group"]'))!);
const codeBox = (label: string) => screen.getByRole('textbox', { name: `Code ${label}` }) as HTMLTextAreaElement;

/** The open + menu's flyout, which sits after the editor's own dialog. */
const addMenu = () => within(screen.getAllByRole('dialog').at(-1)!);
const pressInAdd = (name: string) => fireEvent.click(addMenu().getByRole('button', { name }));
/** Opens the + menu and presses each row of the path in turn. */
const pickFromAdd = (...path: string[]) => {
  fireEvent.click(screen.getByRole('button', { name: 'Add Script' }));
  path.forEach(pressInAdd);
};
/** The open level's rows, the Back row left out. */
const levelRows = (level: string) => within(addMenu().getByRole('group', { name: level }))
  .getAllByRole('button').map((row) => row.textContent);

beforeEach(() => {
  localStorage.clear();
  tree = null;
  eachTurnTree = null;
  itemsTree = null;
  navigations.clear();
});

describe('the Scripts tab', () => {
  it('lists every script under its timing, in the order the runner uses', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    const rows = tree!.getVisible(new Set()).map((row) => row.id.split('|')[0]);
    expect(rows).toEqual([
      'timing:start', 'timing:before', 'stat/warmth', 'timing:output',
      'timing:after', 'world', 'stat/warmth', 'trait/brave', 'entity/resident/rage',
      'timing:switch',
    ]);
    expect(screen.getByText('World · After the AI')).toBeInTheDocument();
    expect(screen.getByText('Temper')).toBeInTheDocument();
  });

  it('selects a timing and shows its name beside the help, then keeps the selection through a script edit', () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    const heading = () => screen.getByRole('button', { name: 'About Scripts' }).parentElement!.textContent;
    expect(heading()).toBe('Scripts');
    selectRow('At Game Start');
    expect(heading()).toBe('At Game Start');
    act(() => bench.ctx().setWorldScripts([...bench.ctx().worldScripts, { id: 'roll', timing: 'start', code: '' }]));
    expect(heading()).toBe('At Game Start');
    selectRow('When a Trait Switches');
    expect(heading()).toBe('When a Trait Switches');
  });

  it('reorders within a timing, writes order on the moved scripts, and undoes the drop in one step', () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    act(() => tree!.onDrop(rowKey('Brave · After the AI'), rowKey('World · After the AI'), 0, new Set()));
    expect(bench.ctx().traits[0].scripts![0].order).toBe(0);
    expect(bench.ctx().worldScripts[0].order).toBe(1);
    expect(bench.ctx().stats[0].scripts!.map((s) => s.order)).toEqual([2, undefined]);
    expect(bench.ctx().entities[0].stats![0].scripts![0].order).toBe(3);
    const after = tree!.getVisible(new Set()).filter((row) => row.id.includes('|')).map((row) => row.id.split('|')[0]);
    expect(after.slice(1)).toEqual(['trait/brave', 'world', 'stat/warmth', 'entity/resident/rage']);

    act(() => bench.history().undo());
    expect(bench.ctx().traits[0].scripts![0].order).toBeUndefined();
    expect(bench.ctx().worldScripts[0].order).toBeUndefined();
    expect(bench.ctx().stats[0].scripts![0].order).toBeUndefined();
    expect(bench.ctx().entities[0].stats![0].scripts![0].order).toBeUndefined();
  });

  it('snaps a drop across timings back and says why', () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    const world = bench.ctx().getWorldData();
    act(() => tree!.onDrop(rowKey('Warmth · After the AI'), rowKey('Warmth · Before the AI'), 0, new Set()));
    act(() => tree!.onDrop(rowKey('Warmth · After the AI'), 'timing:start', 0, new Set()));
    expect(bench.ctx().getWorldData()).toEqual(world);
    const notice = screen.getAllByRole('status').find((el) => el.textContent?.includes('stays in'));
    expect(notice).toHaveTextContent('Warmth · After the AI stays in After the AI. Change its timing with the Timing menu.');
  });

  it('edits the same script as the owner’s own Scripts tab, from either side', async () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    selectRow('Warmth · After the AI');
    fireEvent.change(codeBox('Warmth · After the AI'), { target: { value: 'return 5;' } });
    expect(bench.ctx().stats[0].scripts![0].code).toBe('return 5;');

    fireEvent.click(screen.getByRole('button', { name: /^Open Warmth/ }));
    await waitFor(() => expect(within(screen.getByRole('tablist', { name: 'Stat Fields' })).getByRole('tab', { name: 'Scripts' }))
      .toHaveAttribute('aria-selected', 'true'));
    expect(codeBox('Warmth · After the AI').value).toBe('return 5;');
    fireEvent.change(codeBox('Warmth · After the AI'), { target: { value: 'return 6;' } });

    openScripts();
    selectRow('Warmth · After the AI');
    expect(codeBox('Warmth · After the AI').value).toBe('return 6;');
  });

  it('edits an entity’s own script where the entity keeps it', () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    selectRow('Temper');
    fireEvent.change(codeBox('Temper'), { target: { value: 'owner.stats.Rage.value = 2;' } });
    expect(bench.ctx().entities[0].stats![0].scripts![0].code).toBe('owner.stats.Rage.value = 2;');
  });

  it('keeps an entity edit queued in the same tick as a script write on that entity', () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    selectRow('Temper');
    act(() => {
      bench.ctx().editEntity('resident', (entity) => ({ ...entity, name: 'Odd Wick II' }));
      fireEvent.change(codeBox('Temper'), { target: { value: 'owner.stats.Rage.value = 2;' } });
    });
    expect(bench.ctx().entities[0].name).toBe('Odd Wick II');
    expect(bench.ctx().entities[0].stats![0].scripts![0].code).toBe('owner.stats.Rage.value = 2;');
  });

  it('undoes a typed run in the tab in one step', async () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    selectRow('World · After the AI');
    fireEvent.change(codeBox('World · After the AI'), { target: { value: 'stats.Warmth.value = 7;' } });
    // Keystrokes land in separate tasks, so only the key joins them into one Step.
    await act(() => new Promise((resolve) => { setTimeout(resolve, 0); }));
    fireEvent.change(codeBox('World · After the AI'), { target: { value: 'stats.Warmth.value = 8;' } });
    expect(bench.ctx().worldScripts[0].code).toBe('stats.Warmth.value = 8;');
    act(() => bench.history().undo());
    expect(bench.ctx().worldScripts[0].code).toBe('stats.Warmth.value = 2;');
  });

  it('adds a world script in the picked timing, named by the search text, and undoes the add', () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    fireEvent.change(screen.getByPlaceholderText('Search scripts'), { target: { value: 'Opening Roll' } });
    pickFromAdd('World', 'At Game Start');
    const added = bench.ctx().worldScripts[1];
    expect(added).toMatchObject({ timing: 'start', name: 'Opening Roll', code: '' });
    expect(codeBox('Opening Roll')).toBeInTheDocument();
    // With no search typed the tree stays mounted, and the group's row redraws with its new count.
    const group = (label: string) => screen.getAllByText(label).map((el) => el.closest('div.cursor-pointer')).find(Boolean);
    expect(group('After the AI')?.textContent).toBe('After the AI4');
    pickFromAdd('World', 'After the AI');
    expect(group('After the AI')?.textContent).toBe('After the AI5');
    // The new script takes the last place in its timing, and the rows above it take theirs.
    expect(bench.ctx().worldScripts.at(-1)!.order).toBe(4);
    expect(bench.ctx().worldScripts[0].order).toBe(0);
    act(() => bench.history().undo());

    act(() => bench.history().undo());
    expect(bench.ctx().worldScripts.map((s) => s.id)).toEqual(['weather']);
  });

  it('removes a script from the tab and drops the selection', () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    selectRow('Brave · After the AI');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Script' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(bench.ctx().traits[0]).not.toHaveProperty('scripts');
    expect(screen.queryByRole('textbox', { name: 'Code Brave · After the AI' })).toBeNull();
  });

  it('runs each Blueprint box under the Owner the snapshot derives: the group’s stats, or a trait’s unchecked names', () => {
    renderWorldEditorBench(benchEditorWorld({
      statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }, { id: 'pack', name: 'Pack', parentId: 'bp' }],
      stats: [stat('howl', 'Howl', { groupId: 'pack', scripts: [{ id: 'h-after', timing: 'after', code: 'return 1;' }] }), stat('fang', 'Fang', { groupId: 'pack' })],
      traitGroups: [{ id: 'tbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
      traits: [{ id: 'wild', name: 'Wild', groupId: 'tbp', modifiers: [], scripts: [{ id: 'wl-after', timing: 'after', code: 'return 0;' }] }],
    } as Partial<World>), 'advanced');
    openScripts();
    const ownerOf = (label: string) => {
      selectRow(label);
      return JSON.parse(codeBox(label).dataset.owner!) as unknown;
    };
    expect(ownerOf('Howl · After the AI')).toEqual({ kind: 'blueprint', statNames: ['Howl', 'Fang'] });
    expect(ownerOf('Wild · After the AI')).toEqual({ kind: 'blueprint', statNames: null });
  });

  it('is an Advanced tab', () => {
    renderWorldEditorBench(WORLD, 'simple');
    expect(within(screen.getByRole('tablist', { name: 'Editor Sections' })).queryByRole('tab', { name: /^Scripts/ })).toBeNull();
  });
});

describe('the Scripts tab views', () => {
  const OWNERS_WORLD: World = benchEditorWorld({
    ...WORLD,
    statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }, { id: 'pack', name: 'Pack', parentId: 'bp' }],
    stats: [...WORLD.stats, stat('howl', 'Howl', { groupId: 'pack', scripts: [{ id: 'h-after', timing: 'after', code: 'return 1;' }] })],
    traitGroups: [{ id: 'tbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    traits: [...WORLD.traits, { id: 'wild', name: 'Wild', groupId: 'tbp', modifiers: [], scripts: [{ id: 'wl-after', timing: 'after', code: 'return 0;' }] }],
    entities: [{
      ...WORLD.entities[0],
      traits: [{ id: 'grim', name: 'Grim', modifiers: [], scripts: [{ id: 'g-before', timing: 'before', code: 'return 0;' }] }],
    }],
  } as Partial<World>);

  const segment = (name: string) => screen.getByRole('radio', { name });
  const showView = (name: string) => fireEvent.click(segment(name));
  /** The list's rows as "depth:text", with the grip each draws: '+' a grip, '_' an empty slot, '' none. */
  const listRows = () => {
    const list = screen.getByRole('radiogroup', { name: 'Scripts View' }).parentElement!.parentElement!;
    return [...list.querySelectorAll<HTMLElement>('div.cursor-pointer')].map((row) => {
      const depth = row.style.paddingLeft ? (parseInt(row.style.paddingLeft, 10) - 8) / TREE_INDENT : 0;
      const grip = row.querySelector('svg.lucide-grip-vertical') ? '+' : row.querySelector(':scope > span.w-6') ? '_' : '';
      return `${grip}${depth}:${row.textContent}`;
    });
  };

  it('switches between Turn, Each Turn, Items and Owners from one control that fills the list', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    expect(screen.getAllByRole('radio').map((el) => el.getAttribute('aria-label') ?? el.textContent)).toEqual(['Turn', 'Each Turn', 'Items', 'Owners']);
    expect(screen.getByRole('radiogroup', { name: 'Scripts View' })).toHaveClass('w-full');
    expect(segment('Turn')).toHaveAttribute('data-state', 'on');
    showView('Each Turn');
    expect(screen.getByText('No Effects have Each Turn scripts.')).toBeInTheDocument();
    showView('Items');
    expect(screen.getByText('No items have scripts.')).toBeInTheDocument();
    expect(listRows()).toEqual([]);
  });

  it('lists the turn timings as compact groups with counts and no grip slot, their scripts with grips', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    expect(listRows()).toEqual([
      '0:At Game Start0', '0:Before the AI1', '+1:Warmth · Before the AI', '0:During AI Output0',
      '0:After the AI4', '+1:World · After the AI', '+1:Warmth · After the AI', '+1:Brave · After the AI', '+1:TemperOdd Wick',
      '0:When a Trait Switches0',
    ]);
  });

  it('groups scripts by kind in tab order, then by owner, a named script showing its timing, and no row with a grip', () => {
    renderWorldEditorBench(OWNERS_WORLD, 'advanced');
    openScripts();
    showView('Owners');
    expect(listRows()).toEqual([
      '0:World1', '1:World · After the AI',
      '0:Stats2', '1:Warmth2', '2:Warmth · After the AI', '2:Warmth · Before the AI',
      '0:Traits1', '1:Brave1', '2:Brave · After the AI',
      '0:Entities2', '1:Odd Wick2', '2:TemperAfter the AI', '2:Grim · Before the AI',
      '0:Blueprints2', '1:Pack1', '2:Howl · After the AI', '1:Wild1', '2:Wild · After the AI',
    ]);
  });

  it('edits a script selected in Owners', () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    showView('Owners');
    selectRow('Temper');
    fireEvent.change(codeBox('Temper'), { target: { value: 'return 2;' } });
    expect(bench.ctx().entities[0].stats![0].scripts![0].code).toBe('return 2;');
  });

  it('collapses every group of the shown view with Collapse All', () => {
    renderWorldEditorBench(OWNERS_WORLD, 'advanced');
    openScripts();
    showView('Owners');
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all scripts' }));
    expect(listRows()).toEqual(['0:World1', '0:Stats2', '0:Traits1', '0:Entities2', '0:Blueprints2']);
    fireEvent.click(screen.getByRole('button', { name: 'Expand all scripts' }));
    expect(listRows()).toHaveLength(18);
  });

  it('keeps the view choice on this device across a remount, never in the world', () => {
    const first = renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    showView('Owners');
    expect(localStorage.getItem('fm-scripts-view')).toBe('owners');
    expect(JSON.stringify(first.ctx().getWorldData())).not.toContain('owners');
    first.unmount();
    renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    expect(segment('Owners')).toHaveAttribute('data-state', 'on');
  });

  it('keeps the view a selection opened on this device', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    showView('Items');
    fireEvent.change(screen.getByPlaceholderText('Search scripts'), { target: { value: 'Brave' } });
    selectRow('Brave · After the AI');
    expect(localStorage.getItem('fm-scripts-view')).toBe('turn');
  });

  it('opens Turn when a search picks a script the shown view does not list', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openScripts();
    showView('Items');
    fireEvent.change(screen.getByPlaceholderText('Search scripts'), { target: { value: 'Brave' } });
    selectRow('Brave · After the AI');
    fireEvent.change(screen.getByPlaceholderText('Search scripts'), { target: { value: '' } });
    expect(segment('Turn')).toHaveAttribute('data-state', 'on');
    expect(listRows()).toContain('+1:Brave · After the AI');
    expect(codeBox('Brave · After the AI')).toBeInTheDocument();
  });

  describe('every Script home', () => {
    it('lists item timings, then items, then their scripts with grips, an empty timing at 0, and no group with a grip slot', () => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      showView('Items');
      expect(listRows()).toEqual([
        '0:When Gained0', '0:When Lost0',
        '0:When Equipped1', '1:Sword1', '+2:Sword · When Equipped',
        '0:When Unequipped0',
        '0:When Used2', '1:Sword1', '+2:Swing', '1:Tonic1', '+2:Tonic · When Used',
      ]);
      expect(screen.queryByText('No items have scripts.')).toBeNull();
    });

    describe('item event order', () => {
      // The Sword has three When Used scripts, the Tonic one, and the Sword one When Equipped.
      const ORDER_WORLD: World = benchEditorWorld({
        ...HOMES_WORLD,
        items: [
          { ...blankItem('sword', 'Sword'), scripts: [
            { id: 'swing', name: 'Swing', timing: 'used', code: 'return 1;' },
            { id: 'parry', name: 'Parry', timing: 'used', code: 'return 2;' },
            { id: 'lunge', name: 'Lunge', timing: 'used', code: 'return 3;' },
            { id: 'sword-on', timing: 'equipped', code: 'return 4;' },
          ] },
          { ...blankItem('tonic', 'Tonic'), scripts: [{ id: 'sip', timing: 'used', code: 'return 5;' }] },
        ],
      } as Partial<World>);
      const key = (scriptId: string) => `item/${scriptId === 'sip' ? 'tonic' : 'sword'}|${scriptId}`;
      const drop = (scriptId: string, overId: string) => act(() => itemsTree!.onDrop(key(scriptId), overId, 0, new Set()));
      const swordOrders = (bench: ReturnType<typeof renderWorldEditorBench>) =>
        bench.ctx().items.find((item) => item.id === 'sword')!.scripts!.map((s) => [s.id, s.order]);
      const notice = () => screen.getAllByRole('status').find((el) => el.textContent?.includes('stays'));
      const open = () => {
        const bench = renderWorldEditorBench(ORDER_WORLD, 'advanced');
        openScripts();
        showView('Items');
        return bench;
      };

      it('reorders inside one item and timing, writes order on that item’s scripts, and undoes the drop in one step', () => {
        const bench = open();
        drop('lunge', key('swing'));
        expect(swordOrders(bench)).toEqual([['swing', 1], ['parry', 2], ['lunge', 0], ['sword-on', undefined]]);
        expect(bench.ctx().items.find((item) => item.id === 'tonic')!.scripts![0].order).toBeUndefined();
        expect(listRows().slice(-7)).toEqual(['0:When Used4', '1:Sword3', '+2:Lunge', '+2:Swing', '+2:Parry', '1:Tonic1', '+2:Tonic · When Used']);

        act(() => bench.history().undo());
        expect(swordOrders(bench)).toEqual([['swing', undefined], ['parry', undefined], ['lunge', undefined], ['sword-on', undefined]]);
      });

      it('moves a script dropped on its own item’s row to the top of that item', () => {
        const bench = open();
        drop('parry', 'itemTiming:used:sword');
        expect(swordOrders(bench)).toEqual([['swing', 1], ['parry', 0], ['lunge', 2], ['sword-on', undefined]]);
      });

      it('refuses a drop onto another item and says the script stays with its item', () => {
        const bench = open();
        const world = bench.ctx().getWorldData();
        drop('swing', key('sip'));
        drop('swing', 'itemTiming:used:tonic');
        drop('swing', 'itemTiming:used');
        expect(bench.ctx().getWorldData()).toEqual(world);
        expect(notice()).toHaveTextContent(/^Swing stays with Sword\.Dismiss$/);
      });

      it('refuses a drop into another timing of the same item with the Timing menu’s wording', () => {
        const bench = open();
        const world = bench.ctx().getWorldData();
        drop('swing', key('sword-on'));
        expect(bench.ctx().getWorldData()).toEqual(world);
        expect(notice()).toHaveTextContent('Swing stays in When Used. Change its timing with the Timing menu.');
        drop('swing', 'itemTiming:equipped:sword');
        expect(bench.ctx().getWorldData()).toEqual(world);
        expect(notice()).toHaveTextContent('Swing stays in When Used.');
      });
    });

    it('lists every Effect’s Each Turn script in run order, each with a grip', () => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      showView('Each Turn');
      expect(listRows()).toEqual(['+0:Venom · Each Turn', '+0:Calm · Each Turn']);
      expect(screen.queryByText('No Effects have Each Turn scripts.')).toBeNull();
    });

    it('pins a World Tool’s script at the top of its timing with no grip, and files it under Tools in Owners', () => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      expect(listRows()).toEqual([
        '0:At Game Start0', '0:Before the AI1', '+1:Warmth · Before the AI', '0:During AI Output0',
        '0:After the AI5', '_1:surfTool', '+1:World · After the AI', '+1:Warmth · After the AI', '+1:Brave · After the AI', '+1:TemperOdd Wick',
        '0:When a Trait Switches0',
      ]);
      expect(screen.getByLabelText('Pinned')).toBeInTheDocument();
      showView('Owners');
      expect(listRows()).toEqual([
        '0:World1', '1:World · After the AI',
        '0:Stats2', '1:Warmth2', '2:Warmth · After the AI', '2:Warmth · Before the AI',
        '0:Traits1', '1:Brave1', '2:Brave · After the AI',
        '0:Entities1', '1:Odd Wick1', '2:TemperAfter the AI',
        '0:Items3', '1:Sword2', '2:SwingWhen Used', '2:Sword · When Equipped', '1:Tonic1', '2:Tonic · When Used',
        '0:Effects2', '1:Venom1', '2:Venom · Each Turn', '1:Calm1', '2:Calm · Each Turn',
        '0:Tools1', '1:surfAfter the AI',
      ]);
    });

    it('lands a turn script dropped on a Tool row at the top below the Tool, and never moves the Tool', () => {
      const bench = renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      const world = bench.ctx().getWorldData();
      act(() => tree!.onDrop('tool/surf|surf', rowKey('Brave · After the AI'), 0, new Set()));
      expect(bench.ctx().getWorldData()).toEqual(world);
      act(() => tree!.onDrop(rowKey('Brave · After the AI'), 'tool/surf|surf', 0, new Set()));
      expect(bench.ctx().traits[0].scripts![0].order).toBe(0);
      expect(listRows().slice(5, 8)).toEqual(['_1:surfTool', '+1:Brave · After the AI', '+1:World · After the AI']);
    });

    it.each([
      ['Items', 'Swing', (ctx: Ctx) => ctx.items[0].scripts![0].code],
      ['Each Turn', 'Venom · Each Turn', (ctx: Ctx) => ctx.effects[1].scripts![0].code],
      ['Turn', 'surf', (ctx: Ctx) => ctx.worldTools[0].handler.kind === 'script' ? ctx.worldTools[0].handler.code : null],
    ])('edits a script selected in %s in place, as one undo step', async (view, label, codeOf) => {
      const bench = renderWorldEditorBench(HOMES_WORLD, 'advanced');
      const was = codeOf(bench.ctx());
      openScripts();
      showView(view);
      selectRow(label);
      fireEvent.change(codeBox(label), { target: { value: 'return 7;' } });
      await act(() => new Promise((resolve) => { setTimeout(resolve, 0); }));
      fireEvent.change(codeBox(label), { target: { value: 'return 8;' } });
      expect(codeOf(bench.ctx())).toBe('return 8;');
      act(() => bench.history().undo());
      expect(codeOf(bench.ctx())).toBe(was);
    });

    it.each([
      ['Items', 'Swing', ['When Gained', 'When Lost', 'When Equipped', 'When Unequipped', 'When Used']],
      ['Each Turn', 'Venom · Each Turn', ['Each Turn']],
    ])('offers only its home’s timings in the Timing menu of a script selected in %s', (view, label, timings) => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      showView(view);
      selectRow(label);
      // Opened by keyboard: a click needs pointer capture, which jsdom lacks.
      fireEvent.keyDown(screen.getByRole('combobox', { name: 'Timing' }), { key: 'Enter' });
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(timings);
    });

    it.each([
      ['Items', 'Swing', 'Item Fields', /^Open Sword/],
      ['Each Turn', 'Venom · Each Turn', null, /^Open Venom/],
    ])('opens the owner of a script selected in %s with its box revealed', async (view, label, fieldTabs, button) => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      showView(view);
      selectRow(label);
      fireEvent.click(screen.getByRole('button', { name: button }));
      if (fieldTabs) {
        await waitFor(() => expect(within(screen.getByRole('tablist', { name: fieldTabs })).getByRole('tab', { name: 'Scripts' }))
          .toHaveAttribute('aria-selected', 'true'));
      }
      expect(shownEditorTab()).toMatch(view === 'Items' ? /^Items/ : /^Effects/);
      await waitFor(() => expect(codeBox(label)).toBeInTheDocument());
    });

    it('opens a Tool’s script on the Tools tab', async () => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      selectRow('surf');
      fireEvent.click(screen.getByRole('button', { name: /^Open surf/ }));
      expect(shownEditorTab()).toMatch(/^Tools/);
      await waitFor(() => expect(screen.getByRole('textbox', { name: 'Script' })).toHaveValue('return 6;'));
    });

    it('finds every home’s scripts by search, and opens the view that lists the pick', () => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      const pick = (text: string, label: string) => {
        fireEvent.change(screen.getByPlaceholderText('Search scripts'), { target: { value: text } });
        selectRow(label);
        fireEvent.change(screen.getByPlaceholderText('Search scripts'), { target: { value: '' } });
      };
      pick('Swing', 'Swing');
      expect(segment('Items')).toHaveAttribute('data-state', 'on');
      pick('Venom', 'Venom · Each Turn');
      expect(segment('Each Turn')).toHaveAttribute('data-state', 'on');
      pick('surf', 'surf');
      expect(segment('Turn')).toHaveAttribute('data-state', 'on');
      showView('Owners');
      pick('Swing', 'Swing');
      expect(segment('Owners')).toHaveAttribute('data-state', 'on');
    });

    it('collapses the Items view’s groups with Collapse All', () => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      showView('Items');
      fireEvent.click(screen.getByRole('button', { name: 'Collapse all scripts' }));
      expect(listRows()).toEqual(['0:When Gained0', '0:When Lost0', '0:When Equipped1', '0:When Unequipped0', '0:When Used2']);
      showView('Owners');
      fireEvent.click(screen.getByRole('button', { name: 'Collapse all scripts' }));
      expect(listRows().slice(-3)).toEqual(['0:Items3', '0:Effects2', '0:Tools1']);
    });

    const SHOWN = ['Turn', 'Each Turn', 'Items', 'Owners'] as const;
    // Turn and Owners list a world script; Each Turn and Items do not, so they hand it to Turn.
    const landsIn = (view: typeof SHOWN[number]) => (view === 'Owners' ? 'Owners' : 'Turn');
    const anyRow: Record<typeof SHOWN[number], string> = { Turn: 'Brave · After the AI', 'Each Turn': 'Calm · Each Turn', Items: 'Swing', Owners: 'Swing' };

    it.each(SHOWN)('follows a Find All Uses row to a world script from %s', async (view) => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      showView(view);
      selectRow(anyRow[view]);
      const goToUse = navigations.get(`Code ${anyRow[view]}`)?.goToUse;
      expect(goToUse).toBeTypeOf('function');
      act(() => goToUse!({ entityId: null, rowId: 'weather', world: true, timing: 'after', scriptId: 'weather', name: 'World', line: 1, noOwners: false }));
      expect(segment(landsIn(view))).toHaveAttribute('data-state', 'on');
      await waitFor(() => expect(codeBox('World · After the AI')).toBeInTheDocument());
    });

    it.each(SHOWN)('opens the script a jump from another tab names, the Scripts tab left on %s', async (view) => {
      renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      showView(view);
      selectRow(anyRow[view]);
      const goToUse = navigations.get(`Code ${anyRow[view]}`)!.goToUse!;
      openEditorTab(/^Stats$/);
      act(() => goToUse({ entityId: null, rowId: 'weather', world: true, timing: 'after', scriptId: 'weather', name: 'World', line: 1, noOwners: false }));
      expect(shownEditorTab()).toBe('Scripts');
      expect(segment(landsIn(view))).toHaveAttribute('data-state', 'on');
      await waitFor(() => expect(codeBox('World · After the AI')).toBeInTheDocument());
    });

    it.each(SHOWN)('lands a Formaquestion Insert on its world script from %s', async (view) => {
      const bench = renderWorldEditorBench(HOMES_WORLD, 'advanced');
      openScripts();
      showView(view);
      act(() => scriptInsertTarget()!.insert('start', 'return 9;'));
      expect(bench.ctx().worldScripts.at(-1)).toMatchObject({ timing: 'start', code: 'return 9;' });
      expect(segment(landsIn(view))).toHaveAttribute('data-state', 'on');
      expect(await screen.findByRole('textbox', { name: 'Code World · At Game Start' })).toHaveValue('return 9;');
    });
  });
});

type Ctx = ReturnType<ReturnType<typeof renderWorldEditorBench>['ctx']>;

describe('the Scripts tab’s Add Script menu', () => {
  const TURN = ['At Game Start', 'Before the AI', 'During AI Output', 'After the AI', 'When a Trait Switches'];
  const ITEM = ['When Gained', 'When Lost', 'When Equipped', 'When Unequipped', 'When Used'];
  const MENU_WORLD: World = benchEditorWorld({
    ...HOMES_WORLD,
    statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }, { id: 'body', name: 'Body', parentId: null }],
    stats: [
      ...HOMES_WORLD.stats,
      stat('chill', 'Chill', { groupId: 'body' }),
      stat('howl', 'Howl', { groupId: 'bp' }),
      stat('motto', 'Motto', { type: 'string', value: '' }),
      stat('asleep', 'Asleep', { enabled: false }),
    ],
    traitGroups: [{ id: 'tbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    traits: [...HOMES_WORLD.traits, { id: 'wild', name: 'Wild', groupId: 'tbp', modifiers: [] }],
    entityGroups: [{ id: 'folk', name: 'Townsfolk', parentId: null }],
    entities: [
      { ...HOMES_WORLD.entities[0], traits: [{ id: 'shy', name: 'Shy', modifiers: [] }] },
      { id: 'keeper', name: 'Keeper', groupId: 'folk', locations: ['harbor'], stats: [stat('thirst', 'Thirst')] },
      // Nothing of its own that holds scripts, so neither drill-in lists it.
      { id: 'crow', name: 'Crow', locations: ['harbor'], stats: [stat('call', 'Call', { type: 'string', value: '' })] },
    ],
  } as Partial<World>);

  const open = () => {
    const bench = renderWorldEditorBench(MENU_WORLD, 'advanced');
    openScripts();
    return bench;
  };

  it.each([
    ['World', ['World'], TURN],
    ['a global stat', ['Stat', 'Warmth'], TURN],
    ['an entity’s own stat', ['Stat', 'Odd Wick', 'Rage'], TURN],
    ['a trait', ['Trait', 'Brave'], TURN],
    ['an item', ['Item', 'Sword'], ITEM],
    ['an Effect', ['Effect', 'Venom'], ['Each Turn']],
  ])('offers the Timings of %s’s own panel', (_home, path, timings) => {
    open();
    pickFromAdd(...path);
    expect(levelRows('Timings')).toEqual(timings);
  });

  it('lists global stats under their groups, then the entities with stats of their own, one level down', () => {
    open();
    pickFromAdd('Stat');
    // Howl is a Blueprint stat, Motto holds text, and Crow's one stat holds text.
    expect(levelRows('Stat')).toEqual(['Warmth', 'Body', 'Asleep', 'Townsfolk', 'Odd Wick']);
    // One rule under Back, and one between the global stats and the entities.
    const ruledRows = within(addMenu().getByRole('group', { name: 'Stat' })).getAllByRole('separator');
    expect(ruledRows.map((rule) => rule.nextElementSibling?.textContent)).toEqual(['Townsfolk']);
    pressInAdd('Townsfolk');
    pressInAdd('Keeper');
    expect(levelRows('Stat')).toEqual(['Thirst']);
  });

  it('keeps the Entities tab’s order when the entities it leaves out hold no place', () => {
    const holder = (id: string, name: string, extra: object = {}) =>
      ({ id, name, locations: ['harbor'], stats: [stat(`${id}-s`, 'Nerve')], ...extra });
    // With no stored `order`, the tab shows Dawn Crew, Idle, Night Crew, Cato.
    renderWorldEditorBench(benchEditorWorld({
      entityGroups: [{ id: 'dawn', name: 'Dawn Crew', parentId: null }, { id: 'night', name: 'Night Crew', parentId: null }],
      entities: [
        { id: 'idle', name: 'Idle', locations: ['harbor'] }, holder('cato', 'Cato'),
        holder('ada', 'Ada', { groupId: 'dawn' }), holder('bo', 'Bo', { groupId: 'night' }),
      ],
    } as Partial<World>), 'advanced');
    openScripts();
    pickFromAdd('Stat');
    expect(levelRows('Stat')).toEqual(['Dawn Crew', 'Night Crew', 'Cato']);
  });

  it('stays in Owners after an add made there', async () => {
    open();
    fireEvent.click(screen.getByRole('radio', { name: 'Owners' }));
    pickFromAdd('Item', 'Sword', 'When Used');
    expect(await screen.findByRole('textbox', { name: 'Code Sword · When Used' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Owners' })).toHaveAttribute('data-state', 'on');
  });

  it('lists global traits, then the entities with traits of their own', () => {
    open();
    pickFromAdd('Trait');
    expect(levelRows('Trait')).toEqual(['Brave', 'Odd Wick']);
  });

  it('goes back one level at a time, to the owner level the Timings came from', () => {
    open();
    pickFromAdd('Stat', 'Townsfolk', 'Keeper', 'Thirst');
    pressInAdd('Thirst');
    expect(levelRows('Stat')).toEqual(['Thirst']);
    pressInAdd('Keeper');
    pressInAdd('Townsfolk');
    pressInAdd('Stat');
    expect(addMenu().getByRole('button', { name: 'Stat' })).toHaveFocus();
    pressInAdd('World');
    pressInAdd('World');
    expect(addMenu().getByRole('button', { name: 'World' })).toHaveFocus();
  });

  it('disables a kind with nothing to pick, and never World', () => {
    renderWorldEditorBench(benchEditorWorld({}), 'advanced');
    openScripts();
    pickFromAdd();
    expect(addMenu().getByRole('button', { name: 'World' })).toBeEnabled();
    for (const kind of ['Stat', 'Trait', 'Item', 'Effect']) expect(addMenu().getByRole('button', { name: kind })).toBeDisabled();
  });

  it.each([
    ['a global stat', ['Stat', 'Body', 'Chill', 'Before the AI'], 'Turn', 'Chill · Before the AI', (ctx: Ctx) => ctx.stats.find((s) => s.id === 'chill')!.scripts],
    ['an entity’s own stat', ['Stat', 'Townsfolk', 'Keeper', 'Thirst', 'After the AI'], 'Turn', 'Thirst · After the AI', (ctx: Ctx) => ctx.entities[1].stats![0].scripts],
    ['a global trait', ['Trait', 'Brave', 'Before the AI'], 'Turn', 'Brave · Before the AI', (ctx: Ctx) => ctx.traits[0].scripts],
    ['an entity’s own trait', ['Trait', 'Odd Wick', 'Shy', 'At Game Start'], 'Turn', 'Shy · At Game Start', (ctx: Ctx) => ctx.entities[0].traits![0].scripts],
    ['an item', ['Item', 'Sword', 'When Used'], 'Items', 'Sword · When Used', (ctx: Ctx) => ctx.items[0].scripts],
    ['an Effect', ['Effect', 'Venom', 'Each Turn'], 'Each Turn', 'Venom · Each Turn', (ctx: Ctx) => ctx.effects[1].scripts],
  ])('adds a script to %s, focuses its box in its view, and undoes it in one step', async (_home, path, view, label, scriptsAt) => {
    const bench = open();
    const before = scriptsAt(bench.ctx()) ?? [];
    pickFromAdd(...path);
    const scripts = scriptsAt(bench.ctx())!;
    expect(scripts.slice(0, before.length).map((s) => s.id)).toEqual(before.map((s) => s.id));
    expect(scripts).toHaveLength(before.length + 1);
    expect(scripts.at(-1)!.code).toBe('');
    expect(SCRIPT_TIMING_LABEL[scripts.at(-1)!.timing]).toBe(path.at(-1));
    expect(screen.getByRole('radio', { name: view })).toHaveAttribute('data-state', 'on');
    const boxes = await screen.findAllByRole('textbox', { name: `Code ${label}` });
    expect(boxes).toHaveLength(1);
    await waitFor(() => expect(boxes[0]).toHaveFocus());
    expect(screen.queryByRole('group', { name: 'Timings' })).toBeNull();
    act(() => bench.history().undo());
    expect(scriptsAt(bench.ctx()) ?? []).toEqual(before);
  });

  it('puts a turn script last in the whole timing, and renumbers the rows above it in one step', () => {
    const bench = open();
    pickFromAdd('Stat', 'Warmth', 'After the AI');
    // The timing held the world's, Warmth's, Brave's and Rage's scripts.
    expect(bench.ctx().stats[0].scripts!.at(-1)!.order).toBe(4);
    expect(bench.ctx().worldScripts[0].order).toBe(0);
    expect(bench.ctx().entities[0].stats![0].scripts![0].order).toBe(3);
    act(() => bench.history().undo());
    expect(bench.ctx().worldScripts[0]).not.toHaveProperty('order');
    expect(bench.ctx().entities[0].stats![0].scripts![0]).not.toHaveProperty('order');
  });

  it.each([
    ['item', ['Item', 'Sword', 'When Used'], (ctx: Ctx) => ctx.items.flatMap((i) => i.scripts ?? [])],
    ['Effect', ['Effect', 'Venom', 'Each Turn'], (ctx: Ctx) => ctx.effects.flatMap((e) => e.scripts ?? [])],
  ])('adds an %s script with no order, and writes no other script’s', (_kind, path, all) => {
    const bench = open();
    pickFromAdd(...path);
    expect(all(bench.ctx()).filter((s) => 'order' in s)).toEqual([]);
  });

  it('names the new script with the search text', () => {
    const bench = open();
    fireEvent.change(screen.getByPlaceholderText('Search scripts'), { target: { value: 'Bite' } });
    pickFromAdd('Item', 'Tonic', 'When Gained');
    expect(bench.ctx().items[1].scripts!.at(-1)).toMatchObject({ name: 'Bite', timing: 'gained' });
  });
});

describe('undo of an edit made on the Scripts tab', () => {
  /** One author action, then the event loop moves on as it does between two presses. */
  const step = (action: () => void) => act(async () => {
    action();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const undo = async () => {
    await step(() => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'z', ctrlKey: true }); });
    await frames(2);
  };
  const ringed = () => {
    const rings = document.querySelectorAll<HTMLElement>(`.${LANDING_PULSE_CLASS}`);
    expect(rings).toHaveLength(1);
    return landingTarget(rings[0]);
  };

  /** Types into a script's box on the Scripts tab, then leaves for the Stats tab. */
  const editThenLeave = async (label: string, code: string, view: string) => {
    openScripts();
    fireEvent.click(screen.getByRole('radio', { name: view }));
    selectRow(label);
    await step(() => codeBox(label).focus());
    await step(() => { fireEvent.change(codeBox(label), { target: { value: code } }); });
    await step(() => openEditorTab(/^Stats/));
  };

  it.each([
    ['a world script', 'Turn', 'World · After the AI', (ctx: Ctx) => ctx.worldScripts[0].code],
    ['a stat script', 'Turn', 'Warmth · After the AI', (ctx: Ctx) => ctx.stats[0].scripts![0].code],
    ['a trait script', 'Turn', 'Brave · After the AI', (ctx: Ctx) => ctx.traits[0].scripts![0].code],
    ['an item script', 'Items', 'Swing', (ctx: Ctx) => ctx.items[0].scripts![0].code],
    ['an Effect script', 'Each Turn', 'Venom · Each Turn', (ctx: Ctx) => ctx.effects[1].scripts![0].code],
    ['a Tool script', 'Turn', 'surf', (ctx: Ctx) => (ctx.worldTools[0].handler.kind === 'script' ? ctx.worldTools[0].handler.code : null)],
  ])('returns to the Scripts tab with %s’s row and box, and pulses the box', async (_kind, view, label, codeOf) => {
    const bench = renderWorldEditorBench(HOMES_WORLD, 'advanced');
    const was = codeOf(bench.ctx());
    await editThenLeave(label, 'return 9;', view);

    await undo();
    expect(codeOf(bench.ctx())).toBe(was);
    expect(shownEditorTab()).toMatch(/^Scripts/);
    expect(codeBox(label).value).toBe(was);
    // The detail shows the box of the selected row alone.
    expect(ringed()).toContainElement(codeBox(label));
  });
});

describe('the Each Turn view’s order', () => {
  // Venom holds two Each Turn scripts, Calm one; neither has an order yet.
  const ORDER_WORLD: World = benchEditorWorld({
    ...WORLD,
    effects: [
      effect('venom', 'Venom', { scripts: [
        { id: 'tick', name: 'Tick', timing: 'eachTurn', code: 'return 5;' },
        { id: 'sting', name: 'Sting', timing: 'eachTurn', code: 'return 6;' },
      ] }),
      effect('calm', 'Calm', { scripts: [{ id: 'hush', name: 'Hush', timing: 'eachTurn', code: 'return 4;' }] }),
    ],
  } as Partial<World>);
  const KEY = { tick: 'effect/venom|tick', sting: 'effect/venom|sting', hush: 'effect/calm|hush' } as const;

  const open = () => {
    const bench = renderWorldEditorBench(ORDER_WORLD, 'advanced');
    openScripts();
    fireEvent.click(screen.getByRole('radio', { name: 'Each Turn' }));
    return bench;
  };
  const drop = (active: keyof typeof KEY, over: keyof typeof KEY) =>
    act(() => eachTurnTree!.onDrop(KEY[active], KEY[over], 0, new Set()));
  const rows = () => eachTurnTree!.getVisible(new Set()).map((row) => row.id);
  const orders = (bench: ReturnType<typeof open>) => bench.ctx().effects.map((each) => each.scripts!.map((script) => script.order));

  it('moves an Effect’s scripts as one block above another Effect, writes order on every row, and undoes in one step', () => {
    const bench = open();
    expect(rows()).toEqual([KEY.tick, KEY.sting, KEY.hush]);
    drop('hush', 'tick');
    expect(rows()).toEqual([KEY.hush, KEY.tick, KEY.sting]);
    expect(orders(bench)).toEqual([[1, 2], [0]]);
    act(() => bench.history().undo());
    expect(orders(bench)).toEqual([[undefined, undefined], [undefined]]);
    expect(rows()).toEqual([KEY.tick, KEY.sting, KEY.hush]);
  });

  it('moves the whole block below another Effect when a script drops onto it from above', () => {
    const bench = open();
    drop('tick', 'hush');
    expect(rows()).toEqual([KEY.hush, KEY.tick, KEY.sting]);
    expect(orders(bench)).toEqual([[1, 2], [0]]);
  });

  it('reorders within one Effect and keeps the Effect where it was', () => {
    const bench = open();
    drop('sting', 'tick');
    expect(rows()).toEqual([KEY.sting, KEY.tick, KEY.hush]);
    expect(orders(bench)).toEqual([[1, 0], [2]]);
  });

  it('keeps an Effect of blank scripts where the drag put it', () => {
    const bench = renderWorldEditorBench(benchEditorWorld({
      ...ORDER_WORLD,
      effects: [...ORDER_WORLD.effects!, effect('dull', 'Dull', { scripts: [{ id: 'nap', name: 'Nap', timing: 'eachTurn', code: '' }] })],
    } as Partial<World>), 'advanced');
    openScripts();
    fireEvent.click(screen.getByRole('radio', { name: 'Each Turn' }));
    act(() => eachTurnTree!.onDrop('effect/dull|nap', KEY.tick, 0, new Set()));
    expect(rows()).toEqual(['effect/dull|nap', KEY.tick, KEY.sting, KEY.hush]);
    expect(bench.ctx().effects[2].scripts![0].order).toBe(0);
  });
});
