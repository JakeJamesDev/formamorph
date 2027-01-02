import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { benchEditorWorld, openEditorTab, renderWorldEditorBench } from '@/test/worldEditorBench';
import type { Tool, World } from '@/types';

/** An unsaved Tool draft belongs to the editor, not to its tab. */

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
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), warn: vi.fn() },
  ToastContainer: () => null,
}));

const snapshots = vi.hoisted(() => vi.fn());
vi.mock('@/lib/tools/editorToolSnapshot', async (real) => {
  const actual = await real<typeof import('@/lib/tools/editorToolSnapshot')>();
  return { editorToolSnapshot: snapshots.mockImplementation(actual.editorToolSnapshot) };
});

const tool: Tool = {
  id: 't-roll', name: 'roll_fate', description: 'Purpose.', params: [], handler: { kind: 'template', body: 'Yes.' }, emptyResult: '', offeredTo: ['narration'],
};
const WORLD: World = benchEditorWorld({ tools: [tool] } as Partial<World>);

const nameField = () => screen.getByRole('textbox', { name: 'Name' });

beforeEach(() => localStorage.clear());

describe('an unsaved Tool draft', () => {
  it('survives a tab change and an edit elsewhere, and stays selected', () => {
    const { ctx } = renderWorldEditorBench(WORLD, 'advanced');
    openEditorTab(/Tools/);
    fireEvent.click(screen.getByRole('button', { name: 'Add Tool' }));
    fireEvent.change(nameField(), { target: { value: 'half_made' } });
    openEditorTab(/Entities/);
    act(() => { ctx().updateEntity({ ...ctx().entities[0], name: 'Odder Wick' }); });
    openEditorTab(/Tools/);
    expect(nameField()).toHaveValue('half_made');
    expect(screen.getByText('half_made')).toBeInTheDocument();
    expect(ctx().worldTools).toHaveLength(1);
    expect(ctx().entities.some((e) => e.name === 'Odder Wick')).toBe(true);
  });

  // The draft's Variable menu and completions read the snapshot, so a write from outside the panel renews it.
  it('reads the world again when a stat changes while it is open', () => {
    const { ctx } = renderWorldEditorBench(WORLD, 'advanced');
    openEditorTab(/Tools/);
    fireEvent.click(screen.getByRole('button', { name: 'Add Tool' }));
    act(() => { ctx().addStat({ id: 's', name: 'Courage', type: 'number', description: '', min: 0, max: 10, value: 5, regen: 0 } as never); });
    expect(snapshots.mock.lastCall?.[0].stats?.map((stat: { name: string }) => stat.name)).toContain('Courage');
  });
});
