import type { ReplacementPick } from '@/lib/sourceChecks';

/** The calls that belong to one part of the editor and run from another. Each part registers its own. */
export interface EditorCommands {
  save: () => Promise<boolean>;
  /** Waits for a running save, rolls the pending edits back, then runs `then`. */
  discard: (then: () => void) => void;
  /** Runs `then` now when no save runs, or after the render that follows the running saves. */
  afterSavesRender: (then: () => void) => void;
  /** Opens the unsaved-changes prompt, which runs `then` after its answer. */
  promptLeave: (then: () => void) => void;
  exportWorld: () => void;
  /** Raises Import Media's file picker. */
  importMedia: () => void;
  optimizeImages: () => void;
  /** Drops the pending marks of the links made this visit. */
  clearPendingLinks: () => void;
  /** The flask's one button. */
  toggleBench: () => void;
  closeBench: () => void;
  cancelReplace: () => void;
  pickReplacement: (pick: ReplacementPick) => void;
  endTour: () => void;
  prevTourStep: () => void;
  nextTourStep: () => void;
  playTour: () => void;
  applyTourExample: () => void;
  dismissTourSaveNote: () => void;
  takeTourOffer: () => void;
  openTourEffect: () => void;
  closeTourEffect: () => void;
  editTourTestLine: (text: string) => void;
  dismissModeNote: () => void;
  nextTutorial: () => void;
  prevTutorial: () => void;
}

/** One object for one mounted editor. A call before its part committed is a bug, so it throws. */
export function createEditorCommands() {
  const registered: Partial<EditorCommands> = {};
  const run = <K extends keyof EditorCommands>(key: K): EditorCommands[K] => {
    const found = registered[key];
    if (!found) throw new Error(`The editor command ${key} ran before its part committed`);
    return found;
  };
  const commands: EditorCommands = {
    save: () => run('save')(),
    discard: (then) => run('discard')(then),
    afterSavesRender: (then) => run('afterSavesRender')(then),
    promptLeave: (then) => run('promptLeave')(then),
    exportWorld: () => run('exportWorld')(),
    importMedia: () => run('importMedia')(),
    optimizeImages: () => run('optimizeImages')(),
    clearPendingLinks: () => run('clearPendingLinks')(),
    toggleBench: () => run('toggleBench')(),
    closeBench: () => run('closeBench')(),
    cancelReplace: () => run('cancelReplace')(),
    pickReplacement: (pick) => run('pickReplacement')(pick),
    endTour: () => run('endTour')(),
    prevTourStep: () => run('prevTourStep')(),
    nextTourStep: () => run('nextTourStep')(),
    playTour: () => run('playTour')(),
    applyTourExample: () => run('applyTourExample')(),
    dismissTourSaveNote: () => run('dismissTourSaveNote')(),
    takeTourOffer: () => run('takeTourOffer')(),
    openTourEffect: () => run('openTourEffect')(),
    closeTourEffect: () => run('closeTourEffect')(),
    editTourTestLine: (text) => run('editTourTestLine')(text),
    dismissModeNote: () => run('dismissModeNote')(),
    nextTutorial: () => run('nextTutorial')(),
    prevTutorial: () => run('prevTutorial')(),
  };
  return { commands, register: (part: Partial<EditorCommands>) => { Object.assign(registered, part); } };
}
