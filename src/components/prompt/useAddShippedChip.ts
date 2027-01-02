import { useContext } from 'react';
import { HISTORY_PUSH_TAG } from 'lexical';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ChipVocabularyContext } from '@/lib/chipVocabulary';
import { shippedChipEdit } from '@/lib/missingChip';
import { $spliceFlatRange, serializeRoot } from './promptFieldState';

/** Adds a chip to the field around it where `shipped` has the chip, as one undo step. */
export function useAddShippedChip(chip: string, shipped: string): () => void {
  const [editor] = useLexicalComposerContext();
  const { parse } = useContext(ChipVocabularyContext);
  return () => {
    editor.update(() => {
      const edit = shippedChipEdit(serializeRoot(), shipped, chip);
      if (edit) $spliceFlatRange(parse, edit.start, edit.end, edit.insert);
    }, { tag: HISTORY_PUSH_TAG });
    editor.focus();
  };
}
