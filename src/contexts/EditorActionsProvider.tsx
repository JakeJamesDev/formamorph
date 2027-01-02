import { useEffect, useState, type ReactNode } from 'react';
import { createEditorActions } from '@/lib/editorActions';
import { EditorActionsContext } from '@/contexts/editorActionsHost';
import type { EditorViewStore } from '@/lib/editorViewState';

/** One set of Editor Actions for each mounted editor, over its Editor View Store. */
export function EditorActionsProvider({ store, children }: { store: EditorViewStore; children: ReactNode }) {
  const [host] = useState(() => createEditorActions(store));
  useEffect(() => () => host.dispose(), [host]);
  return <EditorActionsContext.Provider value={host}>{children}</EditorActionsContext.Provider>;
}
