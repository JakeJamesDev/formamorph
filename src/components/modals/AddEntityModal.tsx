import { useTranslation } from 'react-i18next';
import { randomUUID } from '@/lib/uuid';
import { EntityIcon } from '@/lib/elementIcons';
import { linkToSource, unlink, type LibrarySource } from '@/lib/linkedContent';
import type { Entity } from '@/types';
import AddFromLibraryModal from './AddFromLibraryModal';
import { ThumbPicture } from '@/components/PictureImg';

/**
 * Pick one or more entities from the local library and add a copy of each to the world being edited.
 * Every copy gets a fresh id so the world owns what it holds; the link, when the author keeps it, is what
 * makes the copy follow the library item.
 */
const AddEntityModal = ({ open, resume, onOpenChange, onAdd }: {
  open: boolean;
  /** This opening continues the last one, so the picks stay as the author left them. */
  resume?: boolean;
  onOpenChange: (open: boolean) => void;
  /** The whole batch at once: what each copy expects of the world is settled for all of them together. */
  onAdd: (picks: { item: Entity; source?: LibrarySource }[]) => void;
}) => {
  const { t } = useTranslation('game');
  return (
    <AddFromLibraryModal
      open={open}
      resume={resume}
      onOpenChange={onOpenChange}
      kind="entity"
      title={t(($) => $.game.addEntity.title)}
      description={t(($) => $.game.addEntity.description)}
      emptyMessage={t(($) => $.game.addEntity.empty)}
      confirmLabel={t(($) => $.game.addEntity.confirm)}
      renderRow={(item) => (
        <div className="h-8 w-8 shrink-0 overflow-hidden rounded bg-muted flex items-center justify-center">
          {item.image ? (
            <ThumbPicture src={item.image} aspect="portrait" alt={item.name} className="h-full w-full" />
          ) : (
            <EntityIcon className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      )}
      onConfirm={(picks, link) => onAdd(picks.map(({ source, data }) => {
        const entity = unlink(data as Entity);
        return {
          item: { ...entity, id: randomUUID(), ...(link ? { link: linkToSource(source) } : {}) },
          ...(link ? { source } : {}),
        };
      }))}
    />
  );
};

export default AddEntityModal;
