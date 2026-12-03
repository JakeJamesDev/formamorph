import { useDictionaryStore } from '@/contexts/DictionaryStoreContext';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { TagsField } from '@/components/TagsField';
import { LibraryAuthorField } from '@/components/LibraryAuthorField';
import { FieldColumn } from '@/components/modals/FieldColumn';
import { ImageUpload } from '@/lib/UtilityComponents';
import { IMAGE_CAPS } from '@/lib/imageOptim';
import DictionaryBookFields from './DictionaryBookFields';
import type { Dictionary } from '@/types';

/** The ⓘ body beside Cover Image. */
export const DICTIONARY_COVER_INFO = "Shows on the dictionary's listing. Leave it empty to publish with a default cover.";

/**
 * Library metadata and cover beside the book's name and description; stacked below `sm`.
 */
const DictionaryOverviewManager = ({ book, author, onAuthorChange }: {
  book: Dictionary;
  author?: string;
  onAuthorChange: (author: string) => void;
}) => {
  const { updateDictionary } = useDictionaryStore();

  return (
    <div className="flex flex-col sm:flex-row">
      <div className="space-y-6 p-4 pb-0 sm:w-80 sm:shrink-0 sm:pb-4 sm:pr-0">
        <LibraryAuthorField value={author} onChange={onAuthorChange} />
        <TagsField values={book.tags} onChange={(tags) => updateDictionary({ ...book, tags })} />

        <div className="space-y-2">
          <InfoLabel htmlFor="image-upload-dictionary-thumbnail" field="Cover Image" info={DICTIONARY_COVER_INFO} />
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
        <DictionaryBookFields book={book} showEnabled={false} />
      </FieldColumn>
    </div>
  );
};

export default DictionaryOverviewManager;
