import { createContext, useContext, useLayoutEffect } from 'react';
import type { createEditorCommands, EditorCommands } from '@/lib/editorCommands';

export type EditorCommandsHost = ReturnType<typeof createEditorCommands>;

export const EditorCommandsContext = createContext<EditorCommandsHost | null>(null);

const useHost = (): EditorCommandsHost => {
  const host = useContext(EditorCommandsContext);
  if (!host) throw new Error('Editor commands are read outside a World Editor');
  return host;
};

/** The mounted editor's commands; one identity for the editor's life. */
export const useEditorCommands = (): EditorCommands => useHost().commands;

/** A part calls this each render; the commands run the latest committed closures. */
export function useRegisterEditorCommands(part: Partial<EditorCommands>): void {
  const { register } = useHost();
  useLayoutEffect(() => { register(part); });
}
