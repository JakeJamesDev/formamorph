import { useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import type { RevealTab } from '@/lib/historyReveal';

/** One tab's selection write, with one identity for the editor's life. */
export function useSelectTab(tab: RevealTab) {
  const { select } = useEditorActions();
  return useCallback((id: string | null) => select(tab, id), [select, tab]);
}
