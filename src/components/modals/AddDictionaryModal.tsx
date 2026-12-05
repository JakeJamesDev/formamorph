import { useTranslation } from 'react-i18next';
import { randomUUID } from '@/lib/uuid';
import { linkToSource, unlink } from '@/lib/linkedContent';
import type { LibrarySource } from '@/lib/linkedContent';
import type { Dictionary } from '@/types';
import AddFromLibraryModal from './AddFromLibraryModal';

/**
 * Pick one or more dictionaries from the local library and add a copy of each to the world being edited.
 * Every copy gets fresh ids (book + entries) so the world owns what it holds; the link, when the author
 * keeps it, is what makes the copy follow the library item.
 */
const AddDictionaryModal = ({ open, resume, onOpenChange, onAdd }: {
  open: boolean;
  /** This opening continues the last one, so the picks stay as the author left them. */
  resume?: boolean;
  onOpenChange: (open: boolean) => void;
  /** The whole batch at once: what each copy expects of the world is settled for all of them together. */
  onAdd: (picks: { item: Dictionary; source?: LibrarySource }[]) => void;
}) => {
  const { t } = useTranslation('game');
  return (
    <AddFromLibraryModal
      open={open}
      resume={resume}
      onOpenChange={onOpenChange}
      kind="dictionary"
      title={t(($) => $.game.addDictionary.title)}
      description={t(($) => $.game.addDictionary.description)}
      emptyMessage={t(($) => $.game.addDictionary.empty)}
      confirmLabel={t(($) => $.game.addDictionary.confirm)}
      renderRow={(item) => (
        <span className="text-meta text-muted-foreground shrink-0 order-last">
          {t(($) => $.game.addDictionary.entryCount, { count: item.entryCount ?? 0 })}
        </span>
      )}
      onConfirm={(picks, link) => onAdd(picks.map(({ source, data }) => {
        const book = unlink(data as Dictionary);
        return {
          item: {
            ...book,
            id: randomUUID(),
            entries: book.entries.map((e) => ({ ...e, id: randomUUID() })),
            ...(link ? { link: linkToSource(source) } : {}),
          },
          ...(link ? { source } : {}),
        };
      }))}
    />
  );
};

export default AddDictionaryModal;
