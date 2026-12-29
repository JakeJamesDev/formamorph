import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { benchEditorWorld, openEditorTab, renderWorldEditorBench, shownEditorTab } from '@/test/worldEditorBench';
import { markTutorialSeen, TUTORIALS } from '@/lib/tutorials';
import { newEntity } from '@/lib/blankWorld';
import type { EditorActions } from '@/lib/editorActions';
import WorldStorageService from '@/services/WorldStorageService';

const handed = vi.hoisted(() => new Set<unknown>());

vi.mock('@/contexts/editorActionsHost', async (importActual) => {
  const actual = await importActual<typeof import('@/contexts/editorActionsHost')>();
  return {
    ...actual,
    useEditorActions: () => {
      const actions = actual.useEditorActions();
      handed.add(actions);
      return actions;
    },
  };
});

vi.mock('../services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('react-toastify', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

vi.mock('@/services/ModelStorageService', () => ({ default: { getModelMetadata: vi.fn().mockResolvedValue([]) } }));
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));

const storeWorld = vi.mocked(WorldStorageService.storeWorld);

beforeEach(() => {
  localStorage.clear();
  TUTORIALS.forEach((tutorial) => markTutorialSeen(tutorial.id));
  handed.clear();
  storeWorld.mockClear();
});

const worldWith = (id: string, entity: string) => ({
  ...benchEditorWorld({ entities: [newEntity(`${id}-entity`, 0, entity)] }),
  id,
});

describe('Editor Actions', () => {
  it('keep one identity across a tab change, a selection, a typed letter and an undo', () => {
    const view = renderWorldEditorBench(worldWith('first', 'Sedge'), 'simple');
    const author = screen.getByRole('textbox', { name: 'Author' });
    fireEvent.change(author, { target: { value: 'A' } });
    fireEvent.blur(author);
    openEditorTab(/Entities/);
    expect(shownEditorTab()).toMatch(/Entities/);
    fireEvent.click(screen.getByText('Sedge'));
    expect(screen.getByRole('textbox', { name: 'Name' }).textContent).toContain('Sedge');
    act(() => { fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true }); });
    expect(view.ctx().worldOverview.author).not.toBe('A');

    expect(handed.size).toBe(1);
  });

  it('find the owner of a placeholder that the same event added', () => {
    const view = renderWorldEditorBench(worldWith('first', 'Sedge'), 'advanced');
    const [actions] = [...handed] as EditorActions[];
    act(() => {
      view.ctx().addEntity({ ...newEntity('bramble', 1, 'Bramble'), placeholders: [{ id: 'mood', name: 'Mood', values: [] }] });
      actions.openPlaceholder('mood');
    });

    expect(shownEditorTab()).toMatch(/Entities/);
  });

  // The id and the lists must stay one world's.
  it('save one world when a second world loads and saves at once', async () => {
    const view = renderWorldEditorBench(worldWith('first', 'Sedge'), 'simple');
    act(() => { view.ctx().updateWorldOverview({ author: 'Edited' }); });

    act(() => {
      view.ctx().loadWorldData(worldWith('second', 'Bramble'), true);
      fireEvent.keyDown(document.body, { key: 's', ctrlKey: true });
    });

    await waitFor(() => expect(storeWorld).toHaveBeenCalled());
    const names: Record<string, string> = { first: 'Sedge', second: 'Bramble' };
    for (const [stored] of storeWorld.mock.calls) {
      const { id, data } = stored as { id: string; data: { entities: { name: string }[] } };
      expect(data.entities.map((e) => e.name)).toEqual([names[id]]);
    }
  });
});
