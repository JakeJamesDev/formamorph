import 'fake-indexeddb/auto';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { $getRoot, CONTROLLED_TEXT_INSERTION_COMMAND, getNearestEditorFromDOMNode } from 'lexical';
import { describe, expect, it } from 'vitest';
import { useGameData } from '@/contexts/GameDataContext';
import PlaceholderPaletteBar from '@/components/prompt/PlaceholderPaletteBar';
import { panelWorld, renderPanelBench, withEditorProviders } from '@/test/panelBench';
import type { GameLocation, Placeholder } from '@/types';
import LocationManager from './LocationManager';

let stored: GameLocation | undefined;
function Host() {
  const { locations } = useGameData();
  const location = locations.find((l) => l.id === 'lane');
  stored = location;
  if (!location) return null;
  return <LocationManager location={location} tab="presence" onTabChange={() => {}} />;
}

const mount = (over: Partial<GameLocation> = {}) => renderPanelBench(
  panelWorld({ locations: [{ id: 'lane', name: 'Lantern Lane', ...over }] }),
  'simple',
  <Host />,
);

describe("a location's Lock gate on the Presence tab", () => {
  it('shows the Unlocked Requirements after Enabled in Simple mode (Q46)', async () => {
    mount({ unlockedWhen: [{ all: [{ kind: 'time', dayparts: ['night'] }] }] });
    expect(await screen.findByText('Unlocked')).toBeInTheDocument();
    const [enabled, unlocked] = document.querySelectorAll('[data-host-gate]');
    expect(enabled.textContent).toMatch(/^Enabled/);
    expect(unlocked.textContent).toMatch(/^Unlocked/);
    expect(unlocked.textContent).not.toMatch(/Never locked/);
    expect(unlocked.textContent).toMatch(/It is night/);
  });

  it('says it is never locked with no Requirements, and keeps the detail behind a named ⓘ outside the group label', async () => {
    mount();
    await screen.findByText('Unlocked');
    const unlocked = screen.getByRole('group', { name: 'Unlocked' });
    expect(within(unlocked).getByRole('button', { name: 'Add a requirement…' })).toHaveAccessibleDescription('Never locked');
    expect(unlocked.querySelector('p')).toBeNull();
    const info = within(unlocked).getByRole('button', { name: 'More about Unlocked' });
    expect(info.closest('label')).toBeNull();
    await userEvent.click(info);
    expect(await screen.findByText(/except into a location with its own lock/)).toBeInTheDocument();
  });

  it('shows the Locked Text the location stores, after the Unlocked Requirements', async () => {
    mount({ lockedText: 'The gate is barred' });
    const label = await screen.findByText('Locked Text');
    const unlocked = document.querySelectorAll('[data-host-gate]')[1];
    expect(unlocked.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await screen.findByText('The gate is barred')).toBeInTheDocument();
    expect(stored?.lockedText).toBe('The gate is barred');
  });
});

describe('Locked Text waits for a lock', () => {
  const NIGHT = [{ all: [{ kind: 'time' as const, dayparts: ['night' as const] }] }];
  const HERO = { id: 'hero', name: 'Hero', color: '#fca5a5', resolution: 'world', values: [{ id: 'v1', text: 'Wren', weight: 1 }] } as unknown as Placeholder;
  const REASON = 'Add a requirement to "Unlocked" to write this';
  const box = () => screen.findByRole('textbox', { name: 'Locked Text' });
  const isOff = async () => {
    const field = await box();
    await waitFor(() => expect(field).toHaveAttribute('aria-readonly', 'true'));
    expect(field).toHaveAttribute('contenteditable', 'false');
    expect(field).toHaveAccessibleDescription(REASON);
    expect(field).toHaveAttribute('tabindex', '0');
    return field;
  };
  const isOn = async () => {
    const field = await box();
    await waitFor(() => expect(field).toHaveAttribute('contenteditable', 'true'));
    expect(field).not.toHaveAttribute('aria-readonly');
    expect(field).not.toHaveAccessibleDescription(REASON);
    expect(field).not.toHaveAttribute('tabindex');
    return field;
  };
  const settle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 20); }));
  const requirements = (bench: ReturnType<typeof mount>, unlockedWhen: GameLocation['unlockedWhen']) => act(() => {
    bench.ctx().updateLocation({ ...bench.ctx().locations.find((l) => l.id === 'lane')!, unlockedWhen });
  });
  const fieldButton = (name: string) => within(document.querySelector<HTMLElement>('[data-find-field="Locked Text"]')!).getByRole('button', { name });
  // jsdom loses the caret once the box is empty, so the retype goes to Lexical's own input command.
  const typeAtEnd = (field: HTMLElement, text: string) => act(() => {
    const editor = getNearestEditorFromDOMNode(field)!;
    editor.update(() => { $getRoot().selectEnd(); }, { discrete: true });
    editor.dispatchCommand(CONTROLLED_TEXT_INSERTION_COMMAND, text);
  });
  const selectText = (field: HTMLElement) => act(() => {
    const range = document.createRange();
    range.selectNodeContents(field);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });

  it('is disabled with no Requirements and no text', async () => {
    mount();
    await isOff();
    expect(fieldButton('Edit full screen')).toBeDisabled();
  });

  it('counts whitespace as no text and leaves it stored', async () => {
    mount({ lockedText: '  \n ' });
    await isOff();
    expect(stored?.lockedText).toBe('  \n ');
  });

  it('is editable with a Requirement', async () => {
    mount({ unlockedWhen: NIGHT });
    await isOn();
    expect(fieldButton('Edit full screen')).toBeEnabled();
  });

  it('is editable with text and no Requirements', async () => {
    mount({ lockedText: 'The gate is barred' });
    await isOn();
  });

  it('is editable with no Requirements inside a location that has one', async () => {
    renderPanelBench(panelWorld({
      locations: [
        { id: 'city', name: 'Sedge City', unlockedWhen: NIGHT },
        { id: 'ward', name: 'Harbor Ward', parentId: 'city' },
        { id: 'lane', name: 'Lantern Lane', parentId: 'ward' },
      ],
    }), 'simple', <Host />);
    await isOn();
  });

  it('keeps taking input after the box is cleared, and disables only once focus leaves', async () => {
    const user = userEvent.setup();
    mount({ lockedText: 'The gate is barred' });
    const field = await isOn();
    await user.click(field);
    selectText(field);
    await user.keyboard('{Delete}');
    await waitFor(() => expect(stored?.lockedText).toBe(''));
    await settle();
    expect(field).toHaveFocus();
    await isOn();
    typeAtEnd(field, 'x');
    await waitFor(() => expect(stored?.lockedText).toBe('x'));
    selectText(field);
    await user.keyboard('{Delete}');
    await waitFor(() => expect(stored?.lockedText).toBe(''));
    // The field's own toolbar is part of it.
    act(() => fieldButton('Undo').focus());
    await settle();
    await isOn();
    act(() => fieldButton('Undo').blur());
    await isOff();
    // Undo still takes the clear back, and the text enables the field.
    expect(fieldButton('Undo')).toBeEnabled();
    await user.click(fieldButton('Undo'));
    await waitFor(() => expect(stored?.lockedText).toBeTruthy());
    await isOn();
  });

  it('stays editable while its full screen window is open, and settles once that closes and focus leaves', async () => {
    const user = userEvent.setup();
    mount({ lockedText: 'x' });
    await isOn();
    await user.click(fieldButton('Edit full screen'));
    const field = await box();
    await user.click(field);
    selectText(field);
    await user.keyboard('{Delete}');
    await waitFor(() => expect(stored?.lockedText).toBe(''));
    act(() => field.blur());
    await settle();
    await isOn();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const docked = await isOff();
    // Edit full screen is disabled now, so the box takes the focus it would have had.
    await waitFor(() => expect(docked).toHaveFocus());
  });

  it('takes a chip from the palette after a clear, though the press moves focus out', async () => {
    const user = userEvent.setup();
    renderPanelBench(panelWorld({
      locations: [{ id: 'lane', name: 'Lantern Lane', lockedText: 'x' }],
      placeholders: [HERO],
    }), 'simple', withEditorProviders(<><PlaceholderPaletteBar placeholders={[HERO]} /><Host /></>));
    const field = await isOn();
    await user.click(field);
    selectText(field);
    await user.keyboard('{Delete}');
    await waitFor(() => expect(stored?.lockedText).toBe(''));
    const chip = within(document.querySelector<HTMLElement>('[data-chip-palette]')!).getByRole('button', { name: 'Hero' });
    await user.pointer({ keys: '[MouseLeft>]', target: chip });
    await settle();
    await isOn();
    await user.pointer({ keys: '[/MouseLeft]', target: chip });
    await waitFor(() => expect(stored?.lockedText).toContain('hero'));
    await isOn();
  });

  it('settles when a palette press ends without filling the box', async () => {
    const user = userEvent.setup();
    renderPanelBench(panelWorld({
      locations: [{ id: 'lane', name: 'Lantern Lane', lockedText: 'x' }],
      placeholders: [HERO],
    }), 'simple', withEditorProviders(<><PlaceholderPaletteBar placeholders={[HERO]} /><Host /></>));
    const field = await isOn();
    await user.click(field);
    selectText(field);
    await user.keyboard('{Delete}');
    await waitFor(() => expect(stored?.lockedText).toBe(''));
    await user.click(screen.getByRole('button', { name: 'Placeholders' }));
    await isOff();
  });

  it('settles on world undo and redo of the text', async () => {
    const bench = mount();
    await isOff();
    act(() => { bench.ctx().updateLocation({ ...bench.ctx().locations.find((l) => l.id === 'lane')!, lockedText: 'Barred' }); });
    await isOn();
    act(() => { bench.history().undo(); });
    await isOff();
    act(() => { bench.history().redo(); });
    await isOn();
  });

  it('settles on undo and redo of the first and the last Requirement, and keeps the text', async () => {
    const bench = mount();
    await isOff();
    requirements(bench, NIGHT);
    await isOn();
    act(() => { bench.history().undo(); });
    await isOff();
    act(() => { bench.history().redo(); });
    await isOn();
    requirements(bench, undefined);
    await isOff();
    act(() => { bench.history().undo(); });
    await isOn();
  });

  it('keeps the text when the last Requirement goes', async () => {
    const bench = mount({ unlockedWhen: NIGHT, lockedText: 'The gate is barred' });
    await isOn();
    requirements(bench, undefined);
    await isOn();
    expect(stored?.lockedText).toBe('The gate is barred');
  });

  it('puts the detail behind a named ⓘ, outside the group label', async () => {
    mount();
    await box();
    await userEvent.click(screen.getByRole('button', { name: 'More about Locked Text' }));
    expect(await screen.findByText(/nearest lock’s text/)).toBeInTheDocument();
  });
});

describe('a location inside a gated one', () => {
  const NIGHT = [{ all: [{ kind: 'time' as const, dayparts: ['night' as const] }] }];
  const addIn = (gate: string) => within(screen.getByRole('group', { name: gate })).getByRole('button', { name: 'Add a requirement…' });
  const nested = (ward: Partial<GameLocation>, quarter: Partial<GameLocation>, lane: Partial<GameLocation> = {}) => renderPanelBench(
    panelWorld({
      locations: [
        { id: 'city', name: 'Sedge City', enabledWhen: NIGHT, unlockedWhen: NIGHT },
        { id: 'ward', name: 'Harbor Ward', parentId: 'city', ...ward },
        { id: 'quarter', name: 'Lamp Quarter', parentId: 'ward', ...quarter },
        { id: 'lane', name: 'Lantern Lane', parentId: 'quarter', ...lane },
      ],
    }),
    'simple',
    <Host />,
  );

  it('follows the nearest location above with Requirements for that gate, each gate on its own', async () => {
    nested({ unlockedWhen: NIGHT }, {});
    await screen.findByText('Unlocked');
    expect(addIn('Enabled')).toHaveAccessibleDescription('Follows Sedge City');
    expect(addIn('Unlocked')).toHaveAccessibleDescription('Follows Harbor Ward');
  });

  it('reads a rename and a blank name of the location it follows', async () => {
    const bench = nested({}, {});
    await screen.findByText('Unlocked');
    const rename = (name: string) => act(() => {
      bench.ctx().updateLocation({ ...bench.ctx().locations.find((l) => l.id === 'city')!, name });
    });
    rename('Fen City');
    await waitFor(() => expect(addIn('Unlocked')).toHaveAccessibleDescription('Follows Fen City'));
    rename('   ');
    await waitFor(() => expect(addIn('Unlocked')).toHaveAccessibleDescription('Follows Unnamed Location'));
  });

  it('drops the line while it has Requirements of its own', async () => {
    nested({}, {}, { unlockedWhen: NIGHT });
    await screen.findByText('Unlocked');
    expect(screen.getByRole('group', { name: 'Unlocked' }).textContent).not.toMatch(/Follows/);
    expect(addIn('Enabled')).toHaveAccessibleDescription('Follows Sedge City');
  });
});
