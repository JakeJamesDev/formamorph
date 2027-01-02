import { memo, useState } from 'react';
import { useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { DevEditorPrompts } from '@/components/editor/DevEditorPrompts';
import AddDictionaryModal from '@/components/modals/AddDictionaryModal';
import AddEntityModal from '@/components/modals/AddEntityModal';
import ReplaceSourceModal from '@/components/modals/ReplaceSourceModal';
import { useDevRoute } from '@/lib/devRouter';
import { useEditorCommands } from '@/contexts/editorCommandsHost';
import { useBeginAdd } from './editorParts';

/** The dialogs the editor itself opens. */

export function AddFromLibraryDialogsBody() {
  const openDialog = useEditorView('openDialog');
  const setOpenDialog = useEditorViewSetter('openDialog');
  const resume = useEditorView('resumePicker');
  const setResume = useEditorViewSetter('resumePicker');
  const beginAdd = useBeginAdd();
  return (
    <>
      <AddDictionaryModal
        open={openDialog === 'addDictionary'}
        resume={resume}
        onOpenChange={(open) => { setOpenDialog(open ? 'addDictionary' : null); if (!open) setResume(false); }}
        onAdd={(picks) => beginAdd(picks.map((pick) => ({ kind: 'dictionary', ...pick })))}
      />
      <AddEntityModal
        open={openDialog === 'addEntity'}
        resume={resume}
        onOpenChange={(open) => { setOpenDialog(open ? 'addEntity' : null); if (!open) setResume(false); }}
        onAdd={(picks) => beginAdd(picks.map((pick) => ({ kind: 'entity', ...pick })))}
      />
    </>
  );
}
export const AddFromLibraryDialogs = memo(AddFromLibraryDialogsBody);

/** The Bench's Replace From Library repair. It lives here because the Bench is a hook and the picker is a
 *  modal; the Bench only says which copy is being repaired. */
export function ReplaceSourceDialogsBody() {
  const replaceSource = useEditorView('benchReplace');
  const commands = useEditorCommands();
  const devRoute = useDevRoute();
  const [devDone, setDevDone] = useState(false);
  return (
    <>
      {replaceSource && (
        <ReplaceSourceModal
          open
          onOpenChange={(open) => { if (!open) commands.cancelReplace(); }}
          kind={replaceSource.kind}
          name={replaceSource.name}
          onReplace={commands.pickReplacement}
        />
      )}
      {/* DEV: the picker over a canned copy, since in the app it opens only from an Issues row. */}
      {import.meta.env.DEV && devRoute?.modal === 'replaceSource' && !devDone && (
        <ReplaceSourceModal
          open
          onOpenChange={(open) => { if (!open) setDevDone(true); }}
          kind="entity"
          name="Sedge"
          onReplace={() => setDevDone(true)}
        />
      )}
      {import.meta.env.DEV && <DevEditorPrompts modal={devRoute?.modal} fixture={devRoute?.fixture} tab={devRoute?.tab} />}
    </>
  );
}
export const ReplaceSourceDialogs = memo(ReplaceSourceDialogsBody);
