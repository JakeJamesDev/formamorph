import { useCallback, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useDictionaryStore } from '@/contexts/DictionaryStoreContext';

type Selection = {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
};

/** Holds the book waiting on a delete, so asking redraws the dialog and nothing around it. */
function RemoveBookDialog({ askRef, selectedId, onSelect }: Selection & { askRef: Ref<(bookId: string) => void> }) {
  const { t } = useTranslation('editor');
  const { removeDictionary } = useDictionaryStore();
  const [bookToDelete, setBookToDelete] = useState<string | null>(null);
  useImperativeHandle(askRef, () => setBookToDelete, []);
  return (
    <ConfirmDialog
      open={!!bookToDelete}
      onOpenChange={(open) => !open && setBookToDelete(null)}
      title={t(($) => $.editor.useRemoveBook.title)}
      description={t(($) => $.editor.useRemoveBook.description)}
      onConfirm={() => {
        if (bookToDelete) { removeDictionary(bookToDelete); if (bookToDelete === selectedId) onSelect(null); }
        setBookToDelete(null);
      }}
    />
  );
}

/**
 * Asks before it deletes a dictionary and its entries, and clears the selection when it held that book.
 * The caller renders `dialog`.
 */
export function useRemoveBook({ selectedId, onSelect }: Selection): { ask: (bookId: string) => void; dialog: ReactNode } {
  const askRef = useRef<(bookId: string) => void>(null);
  const ask = useCallback((bookId: string) => askRef.current?.(bookId), []);
  return { ask, dialog: <RemoveBookDialog askRef={askRef} selectedId={selectedId} onSelect={onSelect} /> };
}
