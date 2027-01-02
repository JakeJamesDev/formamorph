import { useState } from 'react';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { phValues } from '@/test/placeholderValues';
import { letDropClickGuardEnd } from '@/test/dropClickGuard';
import type { Entity, EntityGroup, GameLocation, Placeholder, Trait } from '@/types';
import { NO_ACTIVE } from '@/lib/traitGates';
import { TraitStoreContext, type TraitStore } from '@/contexts/TraitStoreContext';
import EntityTree from './EntityTree';
import LocationTree from './LocationTree';
import TraitTree from './TraitTree';
import { ScrollArea } from '@/components/ui/scroll-area';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';

/**
 * Redraw cost of the shared tree, read through what each row draws: a row's label renders when the row's
 * spec is built again, so the labels rendered after an action say which rows redrew.
 */

const drawn: string[] = [];

vi.mock('@/components/prompt/PlaceholderText', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/components/prompt/PlaceholderText')>();
  const Counted = (props: React.ComponentProps<typeof real.default>) => {
    drawn.push(props.text);
    return <real.default {...props} />;
  };
  return { ...real, default: Counted };
});

const entity = (id: string, name: string) => ({ id, name }) as unknown as Entity;

const NO_PLACEHOLDERS: Placeholder[] = [];

const world: { entities: Entity[]; groups: EntityGroup[]; locations: GameLocation[]; placeholders: Placeholder[]; rename?: (id: string, name: string) => void } = {
  entities: [], groups: [], locations: [], placeholders: NO_PLACEHOLDERS,
};

vi.mock('@/contexts/GameDataContext', () => ({
  useGameDataOptional: () => null,
  useGameData: () => ({
    entities: world.entities,
    entityGroups: world.groups,
    locations: world.locations,
    setLocations: vi.fn(),
    removeLocation: vi.fn(),
    placeholders: world.placeholders,
    setEntities: vi.fn(),
    setEntityGroups: vi.fn(),
    removeEntity: vi.fn(),
    removeEntityGroup: vi.fn(),
  }),
}));
vi.mock('@/contexts/authoredWorldStore', () => import('@/test/authoredWorldMock'));

const NAMES = ['Ada', 'Bram', 'Cyn', 'Dov', 'Eli', 'Fay'];

function EntityTreeHost() {
  const [entities, setEntities] = useState(NAMES.map((n) => entity(n, n)));
  world.entities = entities;
  world.rename = (id, name) => setEntities((prev) => prev.map((e) => (e.id === id ? { ...e, name } : e)));
  return <EntityTree onDuplicate={() => {}} selectedId={null} onSelect={() => {}} />;
}

const HAIR: Placeholder = { id: 'hair', name: 'Hair', values: phValues(['red']) };
const CHIP = encodePlaceholderToken({ id: 'hair', mode: 'world', placementId: 'v-hair-1' });

function ChipEntityTreeHost() {
  const [placeholders, setPlaceholders] = useState([HAIR]);
  world.placeholders = placeholders;
  world.entities = [entity('chipped', `${CHIP} Ada`), entity('plain', 'Bram'), entity('other', 'Cyn')];
  world.rename = (id, name) => setPlaceholders((prev) => prev.map((p) => (p.id === id ? { ...p, name } : p)));
  return <EntityTree onDuplicate={() => {}} selectedId={null} onSelect={() => {}} />;
}

function LocationTreeHost() {
  const [locations, setLocations] = useState(NAMES.map((n) => ({ id: n, name: n }) as unknown as GameLocation));
  world.locations = locations;
  world.rename = (id, name) => setLocations((prev) => prev.map((l) => (l.id === id ? { ...l, name } : l)));
  return <LocationTree selectedId={null} onSelect={() => {}} />;
}

const NO_STATS: never[] = [];
const NO_GATES = { global: { traits: [], groups: [] }, owners: [], active: NO_ACTIVE, entities: [], persona: { source: 'none' } };
const NO_TRAIT_GROUPS: never[] = [];

function TraitTreeHost() {
  const [traits, setTraits] = useState(NAMES.map((n) => ({ id: n, name: n, modifiers: [], groupId: null }) as unknown as Trait));
  world.rename = (id, name) => setTraits((prev) => prev.map((t) => (t.id === id ? { ...t, name } : t)));
  const store = {
    traits, traitGroups: NO_TRAIT_GROUPS, entities: [], placeholders: NO_PLACEHOLDERS, stats: NO_STATS, gateInput: NO_GATES,
    setTraits: vi.fn(), setTraitGroups: vi.fn(), removeTrait: vi.fn(), removeTraitGroup: vi.fn(), editEntity: vi.fn(),
  } as unknown as TraitStore;
  return <TraitStoreContext.Provider value={store}><TraitTree selectedId={null} onSelect={() => {}} /></TraitStoreContext.Provider>;
}

beforeEach(() => {
  drawn.length = 0;
  world.groups = [];
  world.placeholders = NO_PLACEHOLDERS;
});
// File-wide, so no drag test can forget it.
afterEach(letDropClickGuardEnd);

describe('editing one entity in the entity tree', () => {
  it('redraws that row only', () => {
    render(<EntityTreeHost />);
    expect(drawn.slice().sort()).toEqual(NAMES.slice().sort());
    drawn.length = 0;
  
    act(() => world.rename?.('Cyn', 'Cynthia'));

    expect(screen.getByText('Cynthia')).toBeInTheDocument();
    expect(drawn).toEqual(['Cynthia']);
  });
});

describe('renaming a placeholder in the entity tree', () => {
  it('redraws the rows that show it as a chip and no other', () => {
    render(<ChipEntityTreeHost />);
    drawn.length = 0;

    act(() => world.rename?.('hair', 'Mane'));

    expect(drawn).toEqual([`${CHIP} Ada`]);
    expect(screen.getByText('Mane')).toBeInTheDocument();
  });
});

describe('editing one location in the location tree', () => {
  it('redraws that row only', () => {
    render(<LocationTreeHost />);
    drawn.length = 0;

    act(() => world.rename?.('Dov', 'Dovedale'));

    expect(screen.getByText('Dovedale')).toBeInTheDocument();
    expect(drawn).toEqual(['Dovedale']);
  });
});

describe('editing one trait in the trait tree', () => {
  it('redraws that row only', () => {
    render(<TraitTreeHost />);
    drawn.length = 0;

    act(() => world.rename?.('Eli', 'Elinor'));

    expect(screen.getByText('Elinor')).toBeInTheDocument();
    expect(drawn).toEqual(['Elinor']);
  });
});

describe('an organizing group row', () => {
  const GROUPS: EntityGroup[] = [
    { id: 'town', name: 'Townsfolk', parentId: null, order: 0 },
    { id: 'guard', name: 'Guards', parentId: 'town', order: 0 },
    { id: 'empty', name: 'Strays', parentId: null, order: 1 },
  ];
  // Townsfolk holds Guards and Ada directly; Bram sits one level further down.
  const MEMBERS = [
    { ...entity('ada', 'Ada'), groupId: 'town' }, { ...entity('bram', 'Bram'), groupId: 'guard' }, entity('cyn', 'Cyn'),
  ] as Entity[];

  const onSelect = vi.fn();
  function Host({ initial = MEMBERS }: { initial?: Entity[] }) {
    const [entities, setEntities] = useState(initial);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    world.entities = entities;
    world.groups = GROUPS;
    world.rename = (id, groupId) => setEntities((prev) => prev.map((e) => (e.id === id ? { ...e, groupId } : e)));
    return <EntityTree onDuplicate={() => {}} selectedId={selectedId} onSelect={(id) => { onSelect(id); setSelectedId(id); }} />;
  }
  const row = (name: string) => screen.getByText(name).closest<HTMLElement>('div.cursor-pointer')!;

  beforeEach(() => onSelect.mockClear());

  it('reads muted at full opacity, beside a leaf row that does not', () => {
    render(<Host />);
    expect(row('Townsfolk')).toHaveClass('text-muted-foreground');
    expect(row('Townsfolk').style.opacity).toBe('1');
    expect(row('Ada')).not.toHaveClass('text-muted-foreground');
  });

  it('stands short, selected or not, while a leaf keeps the full row', async () => {
    const user = userEvent.setup();
    render(<Host />);
    expect(row('Townsfolk')).not.toHaveClass('min-h-14');
    expect(row('Ada')).toHaveClass('min-h-14');
    await user.click(screen.getByText('Townsfolk'));
    expect(row('Townsfolk')).not.toHaveClass('min-h-14');
  });

  it('draws a rule between the label and the count, which follows the selected foreground', async () => {
    const user = userEvent.setup();
    render(<Host />);
    const rule = () => row('Townsfolk').querySelector('[data-row-rule]')!;
    expect(rule().previousElementSibling).toHaveTextContent('Townsfolk');
    expect(rule().nextElementSibling).toHaveTextContent('2');
    expect(rule()).toHaveClass('bg-border');
    expect(screen.getByText('Townsfolk')).not.toHaveClass('flex-grow');
    expect(row('Ada').querySelector('[data-row-rule]')).toBeNull();
    await user.click(screen.getByText('Townsfolk'));
    expect(rule()).toHaveClass('bg-primary-foreground/50');
  });

  it('shows an open folder while unfolded and a closed one while folded', async () => {
    const user = userEvent.setup();
    render(<Host />);
    const folder = () => row('Townsfolk').querySelector('svg.lucide-folder, svg.lucide-folder-open')!;
    expect(folder()).toHaveClass('lucide-folder-open');
    await user.click(within(row('Townsfolk')).getByRole('button', { name: 'Collapse group' }));
    expect(folder()).toHaveClass('lucide-folder');
    await user.click(within(row('Townsfolk')).getByRole('button', { name: 'Expand group' }));
    expect(folder()).toHaveClass('lucide-folder-open');
  });

  it('offers no Duplicate or Delete, which a leaf row keeps', () => {
    render(<Host />);
    expect(within(row('Townsfolk')).queryByRole('button', { name: /Duplicate|Delete/ })).toBeNull();
    expect(within(row('Ada')).getByRole('button', { name: 'Duplicate' })).toBeInTheDocument();
    expect(within(row('Ada')).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('counts its direct children, groups and records together, and shows nothing at zero', () => {
    render(<Host />);
    expect(row('Townsfolk').textContent).toBe('Townsfolk2');
    expect(row('Guards').textContent).toBe('Guards1');
    expect(row('Strays').textContent).toBe('Strays');
  });

  it('recounts when a record moves into the group', () => {
    render(<Host />);
    act(() => world.rename?.('cyn', 'town'));
    expect(row('Townsfolk').textContent).toBe('Townsfolk3');
  });

  it('keeps its count while folded, and folds without selecting', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(within(row('Townsfolk')).getByRole('button', { name: 'Collapse group' }));
    expect(screen.queryByText('Ada')).toBeNull();
    expect(row('Townsfolk').textContent).toBe('Townsfolk2');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('selects on click and takes the normal selected style', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(screen.getByText('Townsfolk'));
    expect(onSelect).toHaveBeenCalledWith('town');
    expect(row('Townsfolk')).toHaveAttribute('data-editor-row-selected');
    expect(row('Townsfolk')).toHaveClass('bg-primary', 'text-primary-foreground');
    expect(row('Townsfolk')).not.toHaveClass('text-muted-foreground');
  });
});

describe('a drag move in the tree', () => {
  type Node = { id: string; depth: number };
  const nodes: Node[] = NAMES.map((id) => ({ id, depth: 0 }));
  const calls = { visible: 0, rowSpec: 0, project: 0 };
  // The projected depth steps up by one every time the pointer has moved right by `STEP`.
  const STEP = 40;

  function Host() {
    const adapter: SortableTreeAdapter<Node> = {
      visibleDeps: [],
      rowDeps: [],
      placeholders: [],
      getVisible: () => { calls.visible++; return nodes.map((n) => ({ ...n })); },
      projectDepth: (_visible, _active, _over, offsetLeft) => { calls.project++; return Math.floor(offsetLeft / STEP); },
      onDrop: () => {},
      rowSpec: (node) => { calls.rowSpec++; return { lead: 'none', label: node.id }; },
    };
    return <SortableTree adapter={adapter} selectedId={null} onSelect={() => {}} />;
  }

  beforeEach(() => { calls.visible = 0; calls.rowSpec = 0; calls.project = 0; });

  it('leaves the rows alone while the projected depth holds', async () => {
    const user = userEvent.setup();
    render(<Host />);
    const grip = screen.getAllByRole('button', { name: 'Drag to reorder or nest' })[1];
    await user.pointer([
      { keys: '[MouseLeft>]', target: grip, coords: { clientX: 0, clientY: 0 } },
      { coords: { clientX: 10, clientY: 0 } },
    ]);
    const afterStart = { ...calls };

    // Moves right under STEP, so the projected depth stays 0.
    await user.pointer([{ coords: { clientX: 20, clientY: 0 } }, { coords: { clientX: 30, clientY: 0 } }]);

    expect(calls.project).toBeGreaterThan(afterStart.project);
    expect(calls.visible).toBe(afterStart.visible);
    expect(calls.rowSpec).toBe(afterStart.rowSpec);
    await user.pointer({ keys: '[/MouseLeft]' });
  });

  it('indents the dragged row when the pointer moves a full step', async () => {
    const user = userEvent.setup();
    render(<Host />);
    const grip = screen.getAllByRole('button', { name: 'Drag to reorder or nest' })[1];
    const row = grip.closest<HTMLElement>('div.cursor-pointer');
    await user.pointer([
      { keys: '[MouseLeft>]', target: grip, coords: { clientX: 0, clientY: 0 } },
      { coords: { clientX: 10, clientY: 0 } },
      { coords: { clientX: STEP * 2 + 10, clientY: 0 } },
    ]);

    expect(row?.style.paddingLeft).toBe(`${8 + 2 * 24}px`);
    await user.pointer({ keys: '[/MouseLeft]' });
  });
});

describe('group guides', () => {
  type Node = { id: string; depth: number };
  const nodes: Node[] = [
    { id: 'Arms', depth: 0 }, { id: 'Sword', depth: 1 }, { id: 'Bows', depth: 1 }, { id: 'Longbow', depth: 2 }, { id: 'Lantern', depth: 0 },
  ];

  function Host() {
    const [selected, setSelected] = useState<string | null>(null);
    const adapter: SortableTreeAdapter<Node> = {
      visibleDeps: [],
      rowDeps: [],
      placeholders: [],
      getVisible: () => nodes.map((n) => ({ ...n })),
      projectDepth: () => null,
      onDrop: () => {},
      rowSpec: (node) => ({ lead: 'none', label: node.id }),
    };
    return <SortableTree adapter={adapter} selectedId={selected} onSelect={setSelected} />;
  }

  const rowOf = (name: string) => screen.getByText(name).closest<HTMLElement>('div.cursor-pointer')!;
  const guidesOf = (name: string) => [...rowOf(name).querySelectorAll('[data-tree-guide]')].map((g) => g.getAttribute('data-tree-guide'));

  it('runs a guide beside every row of a group and ends it on the group’s last row', () => {
    render(<Host />);
    expect(guidesOf('Arms')).toEqual([]);
    expect(guidesOf('Sword')).toEqual(['line']);
    // Bows still has Longbow below it inside Arms.
    expect(guidesOf('Bows')).toEqual(['line']);
    // Longbow closes both Bows and Arms.
    expect(guidesOf('Longbow')).toEqual(['end', 'end']);
    expect(guidesOf('Lantern')).toEqual([]);
  });

  it('fills a selected nested row from its own indent, clear of the guides', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(screen.getByText('Longbow'));
    const row = rowOf('Longbow');
    expect(row).toHaveAttribute('data-editor-row-selected');
    expect(row.className).not.toContain('bg-primary');
    const fill = row.querySelector<HTMLElement>('[data-row-fill]');
    expect(fill?.className).toContain('bg-primary');
    expect(fill?.style.left).toBe(`${2 * 24}px`);
  });

  it('fills a selected top-level row across its full width', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(screen.getByText('Lantern'));
    const row = rowOf('Lantern');
    expect(row.className).toContain('bg-primary');
    expect(row.querySelector('[data-row-fill]')).toBeNull();
  });
});

describe('a click in the test after a drop', () => {
  // Runs in order: the second test's click meets the first test's stopper unless the file-wide guard waits it out.
  type Node = { id: string; depth: number };
  const nodes: Node[] = NAMES.map((id) => ({ id, depth: 0 }));

  function Host() {
    const [selected, setSelected] = useState<string | null>(null);
    const adapter: SortableTreeAdapter<Node> = {
      visibleDeps: [],
      rowDeps: [],
      placeholders: [],
      getVisible: () => nodes.map((n) => ({ ...n })),
      projectDepth: () => null,
      onDrop: () => {},
      rowSpec: (node) => ({ lead: 'none', label: node.id }),
    };
    return <SortableTree adapter={adapter} selectedId={selected} onSelect={setSelected} />;
  }

  it('ends a drag on a row', async () => {
    const user = userEvent.setup();
    render(<Host />);
    const grip = screen.getAllByRole('button', { name: 'Drag to reorder or nest' })[1];
    const row = grip.closest<HTMLElement>('div.cursor-pointer');
    await user.pointer([
      { keys: '[MouseLeft>]', target: grip, coords: { clientX: 0, clientY: 0 } },
      { coords: { clientX: 0, clientY: 20 } },
    ]);
    expect(row?.style.opacity).toBe('0.5');
    await user.pointer({ keys: '[/MouseLeft]' });
    expect(row?.style.opacity).toBe('1');
  });

  it('selects the clicked row', async () => {
    const user = userEvent.setup();
    render(<Host />);
    await user.click(screen.getByText(NAMES[0]));
    expect(screen.getByText(NAMES[0]).closest('div.cursor-pointer')).toHaveAttribute('data-editor-row-selected');
  });
});

describe('a gripless tree', () => {
  type Node = { id: string; depth: number };
  const GROUPS = new Set(['Arms', 'Bows']);
  const nodes: Node[] = [
    { id: 'Arms', depth: 0 }, { id: 'Sword', depth: 1 }, { id: 'Bows', depth: 1 }, { id: 'Longbow', depth: 2 }, { id: 'Lantern', depth: 0 },
  ];

  function Host({ gripless }: { gripless?: 'groups' | 'all' }) {
    const adapter: SortableTreeAdapter<Node> = {
      visibleDeps: [],
      rowDeps: [],
      placeholders: [],
      getVisible: () => nodes.map((n) => ({ ...n })),
      projectDepth: () => null,
      onDrop: () => {},
      gripless,
      rowSpec: (node) => (GROUPS.has(node.id)
        ? { lead: 'chevron', collapseLabels: [`Expand ${node.id}`, `Collapse ${node.id}`], label: node.id }
        : { lead: 'none', label: node.id }),
    };
    return <SortableTree adapter={adapter} selectedId={null} onSelect={() => {}} />;
  }

  const rowOf = (name: string) => screen.getByText(name).closest<HTMLElement>('div.cursor-pointer')!;
  /** 'grip', 'slot' (reserved, empty) or 'none'. */
  const gripOf = (name: string) => {
    const row = rowOf(name);
    if (row.querySelector('svg.lucide-grip-vertical')) return 'grip';
    return row.querySelector(':scope > span.w-6') ? 'slot' : 'none';
  };
  const guideLefts = (name: string) => [...rowOf(name).querySelectorAll<HTMLElement>('[data-tree-guide]')].map((g) => g.style.left);

  it('gives every row a grip by default, its guides under the parent grips', () => {
    render(<Host />);
    expect(['Arms', 'Sword', 'Bows', 'Longbow', 'Lantern'].map(gripOf)).toEqual(['grip', 'grip', 'grip', 'grip', 'grip']);
    expect(guideLefts('Longbow')).toEqual(['20px', '44px']);
  });

  it("with 'groups', leaves group rows no grip slot and puts the guides under their chevrons", () => {
    render(<Host gripless="groups" />);
    expect(['Arms', 'Sword', 'Bows', 'Longbow', 'Lantern'].map(gripOf)).toEqual(['none', 'grip', 'none', 'grip', 'grip']);
    expect(guideLefts('Longbow')).toEqual(['16px', '40px']);
  });

  it("with 'all', leaves no row a grip or a grip slot", () => {
    render(<Host gripless="all" />);
    expect(['Arms', 'Sword', 'Bows', 'Longbow', 'Lantern'].map(gripOf)).toEqual(['none', 'none', 'none', 'none', 'none']);
    expect(guideLefts('Sword')).toEqual(['16px']);
  });
});

describe('a long tree', () => {
  const COUNT = 400;
  const names = Array.from({ length: COUNT }, (_, i) => `Entity ${i}`);
  // jsdom has no layout. These are the sizes a browser reports: a 600px viewport and 56px rows.
  const ROW = 56;
  const STEP = ROW + 4;
  const heightOf = (el: Element) => (el.hasAttribute('data-radix-scroll-area-viewport') ? 600 : ROW);
  const realRect = Element.prototype.getBoundingClientRect;
  const realHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
  const realWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
  beforeAll(() => {
    Element.prototype.getBoundingClientRect = function () {
      const height = heightOf(this as Element);
      return { x: 0, y: 0, top: 0, left: 0, right: 600, bottom: height, width: 600, height, toJSON: () => ({}) } as DOMRect;
    };
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return heightOf(this); } });
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 600 });
  });
  afterAll(() => {
    Element.prototype.getBoundingClientRect = realRect;
    if (realHeight) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', realHeight);
    if (realWidth) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', realWidth);
  });

  function LongTree({ scrolls = true, selectedId = null }: { scrolls?: boolean; selectedId?: string | null }) {
    world.entities = names.map((n) => entity(n, n));
    const tree = <EntityTree onDuplicate={() => {}} selectedId={selectedId} onSelect={() => {}} />;
    return scrolls ? <ScrollArea style={{ height: 600 }}>{tree}</ScrollArea> : tree;
  }

  const mounted = () => screen.queryAllByText(/^Entity \d+$/).map((el) => el.textContent ?? '');
  const viewport = () => document.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]')!;
  const scrollTo = (top: number) => act(() => {
    viewport().scrollTop = top;
    viewport().dispatchEvent(new Event('scroll'));
  });

  it('mounts only the rows near the viewport', () => {
    render(<LongTree />);
    const rows = mounted();
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(40);
    expect(rows[0]).toBe('Entity 0');
  });

  it('shows every row in order as it scrolls', () => {
    render(<LongTree />);
    const seen: string[] = [];
    for (let top = 0; top <= COUNT * STEP; top += 300) {
      scrollTo(top);
      for (const name of mounted()) if (!seen.includes(name)) seen.push(name);
    }
    expect(seen).toEqual(names);
  });

  it('keeps the dragged row mounted after it scrolls out of view', async () => {
    const user = userEvent.setup();
    render(<LongTree />);
    const grip = screen.getAllByRole('button', { name: 'Drag to reorder or nest' })[1];
    await user.pointer([
      { keys: '[MouseLeft>]', target: grip, coords: { clientX: 0, clientY: 0 } },
      { coords: { clientX: 0, clientY: 10 } },
    ]);

    scrollTo(300 * STEP);

    expect(mounted()).toContain('Entity 1');
    expect(mounted()).toContain('Entity 300');
    // An unfinished drag leaves dnd-kit swallowing clicks in later tests.
    await user.pointer({ keys: '[/MouseLeft]' });
  });

  it('keeps a selected row mounted, so the find bar can bring it on screen', () => {
    render(<LongTree selectedId="Entity 350" />);
    expect(document.querySelector('[data-editor-row-selected]')?.textContent).toContain('Entity 350');
  });

  it('keeps focus on a chevron whose collapse drops the tree under the window threshold', async () => {
    const user = userEvent.setup();
    world.entities = [
      ...Array.from({ length: 10 }, (_, i) => ({ ...entity(`in-${i}`, `Inside ${i}`), groupId: 'g' }) as Entity),
      ...Array.from({ length: 195 }, (_, i) => entity(`top-${i}`, `Top ${i}`)),
    ];
    world.groups = [{ id: 'g', name: 'Group', parentId: null, order: -1 }];
    render(<ScrollArea style={{ height: 600 }}><EntityTree onDuplicate={() => {}} selectedId={null} onSelect={() => {}} /></ScrollArea>);
    const chevron = screen.getByRole('button', { name: 'Collapse group' });
    chevron.focus();

    await user.keyboard('{Enter}');

    expect(chevron).toBeInTheDocument();
    expect(document.activeElement).toBe(chevron);
    expect(chevron.getAttribute('aria-label')).toBe('Expand group');
  });

  it('mounts every row when no scroll viewport holds it', () => {
    render(<LongTree scrolls={false} />);
    expect(mounted()).toHaveLength(COUNT);
  });
});
