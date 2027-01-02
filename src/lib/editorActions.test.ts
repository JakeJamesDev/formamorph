import { describe, it, expect } from 'vitest';
import { createEditorActions } from './editorActions';
import { createEditorViewStore } from './editorViewState';

describe('an Editor Action', () => {
  it('reads a value written in the same event', () => {
    const store = createEditorViewStore('entities');
    const { actions } = createEditorActions(store);

    store.set('overviewPlace', { tab: 'prompts', kind: 'choices' });
    actions.openWorldSource({ kind: 'world', worldKind: 'details', id: '', name: '' });

    expect(store.get('overviewPlace')).toEqual({ tab: 'details', kind: 'choices' });
    expect(store.get('activeTab')).toBe('overview');
  });
});
