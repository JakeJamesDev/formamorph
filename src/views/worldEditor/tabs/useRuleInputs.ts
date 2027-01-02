import { useEditorView, useEditorViewStore } from '@/contexts/editorViewStore';
import { useStoreSlice } from '@/contexts/storeSlice';

/** Redraws the caller when a value that a tab's rule reads beside the world and the selections changes. */
export function useRuleInputs() {
  // Typing in the Tool draft keeps its id and changes no answer.
  useStoreSlice(useEditorViewStore(), 'toolDraft', (held, next) => held?.tool.id === next?.tool.id);
  useEditorView('mediaFilter');
  useEditorView('mediaGrouping');
}
