import { useTranslation } from 'react-i18next';
import { useDictionaryStore } from '@/contexts/DictionaryStoreContext';
import { i18n } from '@/i18n/instance';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { TagsField } from '@/components/TagsField';
import { LibraryAuthorField } from '@/components/LibraryAuthorField';
import { FieldColumn } from '@/components/modals/FieldColumn';
import { ImageUpload } from '@/lib/UtilityComponents';
import { IMAGE_CAPS } from '@/lib/imageOptim';
import DictionaryBookFields from './DictionaryBookFields';
import { LIBRARY_EDITOR_SHOWS } from '@/lib/libraryEditorShows';
import type { Dictionary } from '@/types';

/** The ⓘ body beside Cover Image. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const dictionaryCoverInfo = (): string => i18n.t(($) => $.editor.dictionaryOverviewManager.coverInfo);

/**
 * Library metadata and cover beside the book's name and description; stacked below `sm`.
 */
const DictionaryOverviewManager = ({ book, author, onAuthorChange }: {
  book: Dictionary;
  author?: string;
  onAuthorChange: (author: string) => void;
}) => {
  const { t } = useTranslation('editor');
  const { updateDictionary } = useDictionaryStore();

  return (
    <div className="flex flex-col sm:flex-row">
      <div className="space-y-6 p-4 pb-0 sm:w-80 sm:shrink-0 sm:pb-4 sm:pr-0">
        <LibraryAuthorField value={author} onChange={onAuthorChange} />
        <TagsField values={book.tags} onChange={(tags) => updateDictionary({ ...book, tags })} />

        <div className="space-y-2">
          <InfoLabel htmlFor="image-upload-dictionary-thumbnail" field={t(($) => $.editor.dictionaryOverviewManager.coverImage)} info={dictionaryCoverInfo()} />
          {/* Capped like a world's thumbnail, and for the same reason: a book downloads as one JSON file
              carrying this inline, so a full-size cover would dwarf the text it is decorating. */}
          <ImageUpload
            id="dictionary-thumbnail"
            value={book.thumbnail ?? null}
            onChange={(thumbnail) => updateDictionary({ ...book, thumbnail })}
            cap={IMAGE_CAPS.thumbnail}
            objectFit="cover"
            previewClassName="w-full max-w-[400px] aspect-video relative rounded-md"
          />
        </div>
      </div>
      <FieldColumn>
        <DictionaryBookFields book={book} showEnabled={LIBRARY_EDITOR_SHOWS.bookEnabled} />
      </FieldColumn>
    </div>
  );
};

export default DictionaryOverviewManager;
