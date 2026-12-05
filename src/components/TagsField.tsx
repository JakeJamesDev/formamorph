import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { TokenAutocomplete } from '@/components/TokenAutocomplete';
import { useDanbooruTags } from '@/lib/useDanbooruTags';

/**
 * Listing tags, as the World Editor's Overview edits them.
 *
 * One component for all three kinds so an entity and a dictionary are tagged from the same vocabulary a world
 * is — the catalog filters across every kind at once, and two tag inputs offering different suggestions
 * would quietly split it into separate tag spaces.
 */
export function TagsField({ values, onChange, label }: {
  values: string[] | undefined;
  onChange: (tags: string[]) => void;
  label?: string;
}) {
  const { t } = useTranslation('game');
  const tagOptions = useDanbooruTags();

  return (
    <div className="space-y-2">
      <Label>{label ?? t(($) => $.game.tagsField.label)}</Label>
      <TokenAutocomplete
        values={values || []}
        onChange={onChange}
        options={tagOptions}
        preserveOrder
        reorderable
        editable
        placeholder={t(($) => $.game.tagsField.placeholder)}
      />
    </div>
  );
}
