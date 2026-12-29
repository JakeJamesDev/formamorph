import { createContext, useContext, useLayoutEffect } from 'react';
import type { createEditorActions, EditorActionInputs, EditorActions } from '@/lib/editorActions';

export type EditorActionsHost = ReturnType<typeof createEditorActions>;

export const EditorActionsContext = createContext<EditorActionsHost | null>(null);

const useHost = (): EditorActionsHost => {
  const host = useContext(EditorActionsContext);
  if (!host) throw new Error('Editor Actions are read outside an EditorActionsProvider');
  return host;
};

/** The mounted editor's actions; one identity for the editor's life. */
export const useEditorActions = (): EditorActions => useHost().actions;

/** The editor calls this each render; the actions read the inputs of the render that committed. */
export function useProvideEditorActions(inputs: EditorActionInputs): void {
  const { setInputs } = useHost();
  useLayoutEffect(() => { setInputs(inputs); });
}
