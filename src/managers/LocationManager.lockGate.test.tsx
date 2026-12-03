import 'fake-indexeddb/auto';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useGameData } from '@/contexts/GameDataContext';
import { panelWorld, renderPanelBench } from '@/test/panelBench';
import type { GameLocation } from '@/types';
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
  it('shows the Unlocked rows after Enabled in Simple mode (Q46)', async () => {
    mount({ unlockedWhen: [{ all: [{ kind: 'time', dayparts: ['night'] }] }] });
    expect(await screen.findByText('Unlocked')).toBeInTheDocument();
    const [enabled, unlocked] = document.querySelectorAll('[data-host-gate]');
    expect(enabled.textContent).toMatch(/^Enabled/);
    expect(unlocked.textContent).toMatch(/^Unlocked/);
    expect(unlocked.textContent).not.toMatch(/Never locked/);
    expect(unlocked.textContent).toMatch(/It is night/);
  });

  it('says it is never locked with no rows, and keeps the detail behind a named ⓘ outside the group label', async () => {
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

  it('shows the Locked Text the location stores, after the Unlocked rows', async () => {
    mount({ lockedText: 'The gate is barred' });
    const label = await screen.findByText('Locked Text');
    const unlocked = document.querySelectorAll('[data-host-gate]')[1];
    expect(unlocked.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await screen.findByText('The gate is barred')).toBeInTheDocument();
    expect(stored?.lockedText).toBe('The gate is barred');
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

  it('follows the nearest location above with rows for that gate, each gate on its own', async () => {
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

  it('drops the line while it has rows of its own', async () => {
    nested({}, {}, { unlockedWhen: NIGHT });
    await screen.findByText('Unlocked');
    expect(screen.getByRole('group', { name: 'Unlocked' }).textContent).not.toMatch(/Follows/);
    expect(addIn('Enabled')).toHaveAccessibleDescription('Follows Sedge City');
  });
});
