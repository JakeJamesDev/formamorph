import { useAuthoredWorldStore } from '@/contexts/authoredWorldStore';
import { useGameData } from '@/contexts/GameDataContext';
import { useProvideEditorActions } from '@/contexts/editorActionsHost';
import { useEditorCommands } from '@/contexts/editorCommandsHost';
import { useEditorMode } from '@/lib/editorMode';
import { useIsMobile } from '@/lib/useIsMobile';
import { useTouring } from '@/lib/authoringTour/progress';
import { useEditorTabTables, type EditorRefs } from './editorParts';

/** Hands the Editor Actions what they read from this render of the editor. */
export function useProvideActionInputs({ editorRoot, dockedSearch, onClose }: {
  editorRoot: EditorRefs['root'];
  dockedSearch: EditorRefs['dockedSearch'];
  onClose: () => void;
}) {
  const { worldId, isWorldDirty, addEntity } = useGameData();
  const world = useAuthoredWorldStore();
  const commands = useEditorCommands();
  const { setMode } = useEditorMode();
  const isMobile = useIsMobile();
  const touring = useTouring(worldId);
  const subTabs = useEditorTabTables();
  useProvideEditorActions({
    isMobile, touring, isWorldDirty, worldId, world, addEntity, setMode, subTabs,
    afterSavesRender: commands.afterSavesRender, promptLeave: commands.promptLeave, onClose, editorRoot, dockedSearch,
  });
}
