import { useState } from 'react';
import { createEditorViewStore } from '@/lib/editorViewState';
import { createEditorCommands } from '@/lib/editorCommands';
import { EditorViewStoreContext } from '@/contexts/editorViewStore';
import { EditorActionsProvider } from '@/contexts/EditorActionsProvider';
import { EditorCommandsContext } from '@/contexts/editorCommandsHost';
import { EditorPreviewRollsProvider } from '@/contexts/EditorPreviewRollsContext';
import { CodeRenameProvider } from '@/components/editor/CodeRenameOffer';
import { LazyNamespaceGate } from '@/i18n/LazyNamespaces';
import type { LazyNamespace } from '@/i18n/instance';
import { BenchRun } from './worldEditor/BenchRun';
import { EditorShell, type EditorShellProps } from './worldEditor/EditorShell';
import { ModeGate } from './worldEditor/ModeGate';

// The editor also shows the authoring tours and the play panels, so it waits for their text too.
const editorNamespaces: readonly LazyNamespace[] = ['editor', 'help', 'play'];

/** What a host's own unsaved-changes prompt needs from the editor: a save and a discard that go through autosave. */
export interface EditorExit {
  /** Resolves false on a failure, after the failure toast. */
  save: () => Promise<boolean>;
  /** Waits for a running save, rolls the pending edits back, then runs `then`. */
  discard: (then: () => void) => void;
  /** Runs `then` now when no save runs, or after the render that follows the running saves. */
  afterSavesRender: (then: () => void) => void;
  /** An autosave wrote the open world during this visit, so Exit drops only the changes since then. */
  autoSaved: boolean;
}

export interface WorldEditorProps extends EditorShellProps {
  /** A Test Bench instrument an outside request opens. */
  initialBenchTab?: string;
  /** The location an outside request aims the Test Bench lens at. */
  initialBenchLocation?: string;
}

/**
 * The World Editor's providers. Nothing here reads a value that changes, so a redraw starts only at the part
 * that reads one.
 */
const WorldEditor = ({ initialBenchTab, initialBenchLocation, ...shell }: WorldEditorProps) => {
  const [viewStore] = useState(() => createEditorViewStore(shell.initialTab));
  const [commandsHost] = useState(createEditorCommands);
  return (
    <LazyNamespaceGate namespaces={editorNamespaces}>
      <ModeGate initialTab={shell.initialTab} requestKey={shell.requestKey}>
        {/* One set of preview rolls for the whole editor, so every field's Preview shows one value per
            placeholder until a Reroll draws again. Editor state only — a save never sees it. */}
        <EditorPreviewRollsProvider>
          {/* Above the panels, so a rename committed on any of them reaches the one offer and its dialog. */}
          <CodeRenameProvider>
            <EditorViewStoreContext.Provider value={viewStore}>
              <EditorActionsProvider store={viewStore}>
                <EditorCommandsContext.Provider value={commandsHost}>
                  {/* Before the shell, so the Bench's commands and values exist when the parts commit. */}
                  <BenchRun requestKey={shell.requestKey} initialBenchTab={initialBenchTab} initialBenchLocation={initialBenchLocation} />
                  <EditorShell {...shell} />
                </EditorCommandsContext.Provider>
              </EditorActionsProvider>
            </EditorViewStoreContext.Provider>
          </CodeRenameProvider>
        </EditorPreviewRollsProvider>
      </ModeGate>
    </LazyNamespaceGate>
  );
};

export default WorldEditor;
