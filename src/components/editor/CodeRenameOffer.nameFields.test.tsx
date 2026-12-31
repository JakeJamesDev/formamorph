import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAuthoredWorld } from '@/contexts/authoredWorldStore';
import { FindBarPart } from '@/components/editor/FindBarPart';
import { EditorViewStoreContext } from '@/contexts/editorViewStore';
import { createEditorViewStore } from '@/lib/editorViewState';
import BodiesSection from '@/managers/BodiesSection';
import CurrenciesEditor from '@/managers/CurrenciesEditor';
import ItemManager from '@/managers/ItemManager';
import SlotsSection from '@/managers/SlotsSection';
import { blankItem } from '@/lib/items';
import { bodyFixture } from '@/test/bodyFixture';
import { panelWorld, renderPanelBench, withEditorProviders } from '@/test/panelBench';
import type { World } from '@/types';

/** The name fields and Find and Replace that raise the offer for items, Currencies, Bodies, Slots, Effects, Skills and World Options. */

vi.mock('@/services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));

// The real item name field is a Lexical editor. A plain input over the same value and commit handlers drives it.
vi.mock('@/components/prompt/PlaceholderField', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/components/prompt/PlaceholderField')>(),
  PlaceholderNameField: (props: {
    value: string; ariaLabel: string; onChange: (next: string) => void; onFocus?: () => void; onBlur?: () => void;
  }) => (
    <input aria-label={props.ariaLabel} value={props.value} onChange={(e) => props.onChange(e.target.value)} onFocus={props.onFocus} onBlur={props.onBlur} />
  ),
}));

const script = (code: string) => [{ id: 's', timing: 'after' as const, code }];

const render = (over: Partial<World>, panel: ReactNode) =>
  renderPanelBench(panelWorld(over), 'advanced', withEditorProviders(<>{panel}<button type="button">elsewhere</button></>));

const ItemHost = () => {
  const item = useAuthoredWorld('items')[0];
  if (!item) return null;
  return <ItemManager item={item} tab="profile" onTabChange={() => {}} placeholderId={null} onPlaceholderIdChange={() => {}} onOpenWorldPlaceholder={() => {}} />;
};

const rename = async (field: HTMLElement, name: string) => {
  const user = userEvent.setup();
  await user.clear(field);
  await user.type(field, name);
  await user.click(screen.getByRole('button', { name: 'elsewhere' }));
  return user;
};

const CASES: { kind: string; over: Partial<World>; panel: ReactNode; field: () => HTMLElement; code: string; after: string }[] = [
  {
    kind: 'item', over: { items: [blankItem('i', 'Lamp')] }, panel: <ItemHost />, field: () => screen.getByLabelText('Name'),
    code: 'items.Lamp.give(persona); return persona.items[0].item === "Lamp";',
    after: 'items.Torch.give(persona); return persona.items[0].item === "Torch";',
  },
  {
    kind: 'Currency', over: { currencies: [{ id: 'c', name: 'Lamp', backing: { kind: 'name' } }] }, panel: <CurrenciesEditor />,
    field: () => screen.getByLabelText('Currency Name'),
    code: 'return currencies.Lamp.balance(persona);', after: 'return currencies.Torch.balance(persona);',
  },
  {
    kind: 'Body', over: { bodies: [bodyFixture({ id: 'b', name: 'Lamp', entries: [] })] }, panel: <BodiesSection />,
    field: () => screen.getByLabelText('Name'),
    code: 'persona.body = "Lamp"; return persona.body?.name === "Lamp";',
    after: 'persona.body = "Torch"; return persona.body?.name === "Torch";',
  },
  {
    kind: 'slot', over: { slots: [{ id: 'h', name: 'Lamp' }] }, panel: <SlotsSection />, field: () => screen.getByLabelText('Slot Name'),
    code: 'persona.items[0].equip("Lamp"); return persona.items[0].slot === "Lamp";',
    after: 'persona.items[0].equip("Torch"); return persona.items[0].slot === "Torch";',
  },
];

beforeEach(() => { localStorage.clear(); });

describe('the rename offer from a name field', () => {
  it.each(CASES)('asks about the $kind, and updates the scripts on Update Code', async ({ kind, over, panel, field, code, after }) => {
    const { ctx } = render({ ...over, scripts: script(code) }, panel);
    const user = await rename(field(), 'Torch');

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Update Code References');
    expect(dialog).toHaveTextContent(`The code of 1 world script names the ${kind} “Lamp”`);
    await user.click(within(dialog).getByRole('button', { name: 'Update Code' }));
    expect(ctx().worldScripts[0].code).toBe(after);
  });

  it('asks on Enter in the Body name field', async () => {
    render({ bodies: [bodyFixture({ id: 'b', name: 'Lamp', entries: [] })], scripts: script('persona.body = "Lamp";') }, <BodiesSection />);
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Torch');
    // Dispatched: userEvent's Enter would also press the dialog's Cancel, which a browser does not.
    fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Enter' });

    expect(screen.getByRole('alertdialog')).toHaveTextContent('names the Body “Lamp”');
  });

  it('changes the name and no script on Leave Code', async () => {
    const code = 'return persona.items[0].slot === "Lamp";';
    const { ctx } = render({ slots: [{ id: 'h', name: 'Lamp' }], scripts: script(code) }, <SlotsSection />);
    const user = await rename(screen.getByLabelText('Slot Name'), 'Torch');

    await user.click(screen.getByRole('button', { name: 'Leave Code' }));
    expect(ctx().slots[0].name).toBe('Torch');
    expect(ctx().worldScripts[0].code).toBe(code);
  });
});

const findBar = (
  <EditorViewStoreContext.Provider value={createEditorViewStore()}>
    <FindBarPart layout="floating" onNavigate={() => {}} onClose={() => {}} />
  </EditorViewStoreContext.Provider>
);

/** Types both terms and presses `button` once the debounced search has armed it. */
const findAndPress = async (query: string, replacement: string, button: 'Replace' | 'Replace all', skip = 0) => {
  const user = userEvent.setup();
  fireEvent.change(await screen.findByRole('textbox', { name: 'Find' }), { target: { value: query } });
  await user.click(screen.getByRole('button', { name: 'Show replace' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Replace with' }), { target: { value: replacement } });
  const press = await screen.findByRole('button', { name: button });
  await vi.waitFor(() => expect(press).toBeEnabled());
  for (let i = 0; i < skip; i += 1) await user.click(screen.getByRole('button', { name: 'Next match' }));
  await user.click(press);
  if (button === 'Replace all') await user.click(screen.getByRole('button', { name: 'Replace All' }));
  return user;
};

describe('the rename offer from Find and Replace', () => {
  it.each([
    { kind: 'item', over: { items: [blankItem('i', 'Old Lamp')] }, code: 'items["Old Lamp"].give(persona);' },
    { kind: 'Effect', over: { effects: [{ id: 'e', name: 'Old Lamp', description: '' }] }, code: 'effects["Old Lamp"].apply(persona);' },
    { kind: 'Skill', over: { skills: [{ id: 'k', name: 'Old Lamp', description: '' }] }, code: 'return skills["Old Lamp"].name;' },
    { kind: 'Currency', over: { currencies: [{ id: 'c', name: 'Old Lamp', backing: { kind: 'name' } }] }, code: 'return currencies["Old Lamp"].balance(persona);' },
    { kind: 'Body', over: { bodies: [bodyFixture({ id: 'b', name: 'Old Lamp', entries: [] })] }, code: 'persona.body = "Old Lamp";' },
    { kind: 'slot', over: { slots: [{ id: 'h', name: 'Old Lamp' }] }, code: 'persona.items[0].equip("Old Lamp");' },
    {
      kind: 'World Option', over: { options: [{ id: 'o', type: 'boolean', name: 'Old Lamp', default: false }] },
      code: 'return options["Old Lamp"].value;', skip: 1,
    },
    {
      // Mara's Copy is stored as "Cloak", so only the Blueprint's name matches the search.
      kind: 'placeholder',
      over: {
        placeholderGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, order: 0, system: 'blueprints' }],
        placeholders: [{ id: 'coat', name: 'Old', groupId: 'bp', values: [] }],
        entities: [{ id: 'mara', name: 'Mara', placeholders: [{ id: 'copy', name: 'Cloak', blueprintId: 'coat', values: [{ id: 'wool', text: 'wool' }] }] }],
      },
      code: 'return entities.Mara.placeholders.Cloak;', after: 'return entities.Mara.placeholders.New;',
    },
  ])('asks when Replace changes the name of the $kind', async ({ kind, over, code, skip, after }) => {
    const { ctx } = render({ ...over, scripts: script(code) } as Partial<World>, findBar);
    // One match, the name: Replace All would also rewrite the script text, and leave the offer nothing.
    // The Scripts tab comes before Options, so its match is first and `skip` steps past it.
    const user = await findAndPress('Old', 'New', 'Replace', skip);

    expect(await screen.findByText(new RegExp(`names the ${kind} “${after ? 'Old' : 'Old Lamp'}”`))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update Code' }));
    expect(ctx().worldScripts[0].code).toBe(after ?? code.replace('Old Lamp', 'New Lamp'));
  });

  it('leaves the script as it is on Replace, and says why', async () => {
    const code = 'return stats.Health.value;';
    const { ctx } = render({ scripts: script(code) } as Partial<World>, findBar);
    await findAndPress('Health', 'Hit Points', 'Replace');

    expect(screen.getByText(/would cause a syntax error/)).toBeInTheDocument();
    expect(ctx().worldScripts[0].code).toBe(code);
  });

  it('keeps a script that Replace All would break, says so, and offers the bracket form', async () => {
    const stats = [{ id: 'hp', name: 'Health', type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [] }];
    const code = 'return stats.Health.value;';
    const { ctx } = render({ stats, scripts: script(code) } as Partial<World>, findBar);
    const user = await findAndPress('Health', 'Hit Points', 'Replace all');

    expect(ctx().stats[0].name).toBe('Hit Points');
    expect(ctx().worldScripts[0].code).toBe(code);
    expect(screen.getByText(/Skipped 1 match that would cause a syntax error/)).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Update Code' }));
    expect(ctx().worldScripts[0].code).toBe("return stats['Hit Points'].value;");
  });
});
