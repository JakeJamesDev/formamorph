import { useTranslation } from 'react-i18next';
import { SelectedContentActions } from '@/components/ContentLinkStatus';
import { useEditorMode } from '@/lib/editorMode';
import type { Dictionary, Entity } from '@/types';
import { useLinking } from '../editorParts';

/** Save to Library on the two tabs that act on a selected item. Export sits in this button's menu. */
export function LibraryActions({ item }: { item: Entity | Dictionary | null | undefined }) {
  const { t } = useTranslation('editor');
  const linking = useLinking();
  const { advanced } = useEditorMode();
  return (
    <SelectedContentActions
      disabled={!item}
      {...(item
        ? linking.controlFor(item, advanced)
        : { faceLabel: t(($) => $.editor.worldEditor.saveToLibrary), faceTip: t(($) => $.editor.worldEditor.selectEntityOrDictionaryFirst), onFace: () => {}, menu: [] })}
    />
  );
}
