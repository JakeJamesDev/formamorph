import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { TokenAutocomplete } from '@/components/TokenAutocomplete';
import { placeholderVocabulary, type ChipVocabulary } from '@/lib/chipVocabulary';
import { describePlaceholders, lonePlaceholderToken, placeholderValueLine } from '@/lib/placeholders';
import { pinTarget, withPinnedValue } from '@/lib/placeholderPins';
import type { Placeholder, PlaceholderPin } from '@/types';

/**
 * The value box every pin row edits with: free text with the pinned placeholder's authored values
 * suggested, since a source may pin a value the list doesn't carry (a "Redhead" trait naming a shade nobody
 * else rolls). The text goes through the writer that names the value by id when the list carries it, so
 * picking "Red" survives the author re-spelling it and a shade typed off the list stays free text.
 */
export function PinValueField({ pin, placeholders, vocabulary, onChange }: {
  pin: PlaceholderPin;
  /** Where the pinned placeholder and its values are read from: the world's combined view, or a library
   *  item's own list. */
  placeholders: readonly Placeholder[];
  /** The vocabulary over `placeholders`, when the rows around this box share one. */
  vocabulary?: ChipVocabulary;
  onChange: (next: PlaceholderPin) => void;
}) {
  const { t } = useTranslation('editor');
  const pinVocab = useMemo(() => vocabulary ?? placeholderVocabulary(placeholders), [vocabulary, placeholders]);
  /** A value as the box shows it. A value that is exactly one chip is a part, so it reads as the part it
   *  names — the same reading the Values field gives it, and the one an author picking a variant is after.
   *  A chip inside longer text is prose, so it reads as what it will resolve to. What the pin stores is the
   *  value itself either way. */
  const describeValue = (value: string) => {
    const lone = lonePlaceholderToken(value);
    if (lone) return pinVocab.label(lone);
    return placeholderValueLine(describePlaceholders(value, placeholders)) || value;
  };
  return (
    // w-full to match the SelectTrigger beside it — equal flex bases split the row in half.
    <div className="w-full min-w-0">
      <TokenAutocomplete
        single
        openOnFocus
        values={pin.value ? [pin.value] : []}
        onChange={(vals) => onChange(withPinnedValue(pin, vals[0] ?? '', placeholders))}
        options={pinTarget(pin, placeholders)?.values.map((v) => v.text) ?? []}
        describe={describeValue}
        ariaLabel={t(($) => $.editor.pinValueField.pinnedValueLabel)}
        placeholder={t(($) => $.editor.pinValueField.pinnedValuePlaceholder)}
      />
    </div>
  );
}

export default PinValueField;
