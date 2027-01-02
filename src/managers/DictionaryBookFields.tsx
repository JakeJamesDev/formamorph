import { useTranslation } from 'react-i18next';
import { useDictionaries, useDictionaryCalls } from '@/contexts/dictionaryStoreHooks';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Hint } from '@/components/ui/typography';
import { useEditorMode } from '@/lib/editorMode';
import { useDerivedWorldOptional } from '@/contexts/authoredWorldStore';
import { statCodeName } from '@/lib/statCodeNames';
import { useRenameField } from '@/lib/useCodeRename';
import type { Dictionary, Placeholder } from '@/types';
import { WorldInput, WorldTextarea } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';

/** Stable empty list, so the rename reader keeps its identity where there is no world. */
const EMPTY_PLACEHOLDERS: Placeholder[] = [];

/** What a book is: its Name, with the rename offer, its Description, and Enabled in Advanced mode. */
const DictionaryBookFields = ({ book, showEnabled = true }: { book: Dictionary; showEnabled?: boolean }) => {
  const { t } = useTranslation('editor');
  const { updateDictionary } = useDictionaryCalls();
  const dictionaries = useDictionaries();
  const { advanced } = useEditorMode();
  // A book that owns placeholders is a node of the `placeholders` map, so a rename moves the owner segment
  // of every path through it. The map keys that segment through `statCodeName`, so the offer reads it so too.
  const placeholders = useDerivedWorldOptional('allPlaceholders') ?? EMPTY_PLACEHOLDERS;
  const rename = useRenameField({
    root: 'placeholders',
    value: book.name,
    siblings: dictionaries,
    ownId: book.id,
    codeNameOf: (name) => statCodeName(name, placeholders),
    subject: { kind: 'dictionary', id: book.id },
  });
  return (
    <div className="space-y-4">
      {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
      <div className="space-y-2" {...fieldFrame('name')}>
        <Label>{t(($) => $.editor.dictionaryBookFields.name)}</Label>
        <WorldInput
          value={book.name}
          onChange={(e) => updateDictionary({ ...book, name: e.target.value })}
          aria-label={t(($) => $.editor.dictionaryBookFields.name)}
          onFocus={rename.onFocus}
          onBlur={rename.onBlur}
          onKeyDown={(e) => { if (e.key === 'Enter') rename.onSubmit(); }}
        />
      </div>
      {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
      <div className="space-y-2" {...fieldFrame('description')}>
        <Label>{t(($) => $.editor.dictionaryBookFields.description)}</Label>
        <Hint>{t(($) => $.editor.dictionaryBookFields.descriptionHint)}</Hint>
        <WorldTextarea
          value={book.description ?? ''}
          onChange={(e) => updateDictionary({ ...book, description: e.target.value })}
          aria-label={t(($) => $.editor.dictionaryBookFields.description)}
          rows={3}
        />
      </div>
      {advanced && showEnabled && (
        // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
        <label className="flex items-center gap-2 text-label" {...fieldFrame('enabled')}>
          <Checkbox
            checked={book.enabled !== false}
            onCheckedChange={(v) => updateDictionary({ ...book, enabled: v === true })}
          />
          {t(($) => $.editor.dictionaryBookFields.enabled)}
        </label>
      )}
    </div>
  );
};

export default DictionaryBookFields;
