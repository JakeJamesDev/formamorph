import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EditorViewStoreContext } from '@/contexts/editorViewStore';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { createEditorViewStore } from '@/lib/editorViewState';
import { blankTool } from '@/lib/tools/toolDraft';
import { SelectionRun } from './SelectionRun';

// The provider lists the library on mount; jsdom has no IndexedDB.
vi.mock('@/services/WorldStorageService', () => ({ default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]) } }));

const select = vi.fn();
vi.mock('@/contexts/editorActionsHost', () => ({ useEditorActions: () => ({ select }) }));

describe('the selection check', () => {
  it('runs when only the Tool draft changes', () => {
    const view = createEditorViewStore();
    render(
      <GameDataProvider>
        <EditorViewStoreContext.Provider value={view}>
          <SelectionRun />
        </EditorViewStoreContext.Provider>
      </GameDataProvider>,
    );
    // The world has no Tool, so the draft alone holds the selection.
    act(() => {
      view.set('toolDraft', { tool: blankTool('t-new'), editTab: 'definition', kept: {}, saved: false });
      view.set('selection:tools', 't-new');
    });
    expect(select).not.toHaveBeenCalled();

    act(() => { view.set('toolDraft', null); });
    expect(select).toHaveBeenCalledWith('tools', null);
  });
});
