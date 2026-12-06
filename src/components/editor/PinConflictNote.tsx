import { Trans, useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { formatListParts } from '@/i18n/formatLocale';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { pinConflict, type PinEditorWorld, type PinRow, type PinSourceKind, type PinSourceRef } from '@/lib/placeholderPins';
import { Meta } from '@/components/ui/typography';

const kindRule = (): string => i18n.t(($) => $.editor.pinConflictNote.kindRule);

/** The tie-break inside one kind, phrased for the kind being edited. Two locations never apply together,
 *  so a location has none. */
const orderRule = (kind: PinSourceKind): string | undefined => {
  switch (kind) {
    case 'trait': return i18n.t(($) => $.editor.pinConflictNote.orderRule.trait);
    case 'descriptor': return i18n.t(($) => $.editor.pinConflictNote.orderRule.descriptor);
    case 'value': return i18n.t(($) => $.editor.pinConflictNote.orderRule.value);
    case 'option': return i18n.t(($) => $.editor.pinConflictNote.orderRule.option);
    case 'location': return undefined;
  }
};

/** The edited source itself, as the winner of its own conflict. */
const selfName = (kind: PinSourceKind): string => {
  switch (kind) {
    case 'trait': return i18n.t(($) => $.editor.pinConflictNote.self.trait);
    case 'location': return i18n.t(($) => $.editor.pinConflictNote.self.location);
    case 'descriptor': return i18n.t(($) => $.editor.pinConflictNote.self.descriptor);
    case 'value':
    case 'option': return i18n.t(($) => $.editor.pinConflictNote.self.value);
  }
};

/**
 * Names every other pin on the same placeholder, from any source, and says which one the precedence rules
 * pick. Silent when nothing else claims it — the common case, where an extra line would just be noise —
 * and where there is no world to read rivals from (a library modal).
 */
export function PinConflictNote({ world, placeholderId, source, onOpenTrait }: {
  world: PinEditorWorld | null;
  placeholderId: string;
  /** The pin's own source, left out of its own rivals. */
  source: PinSourceRef;
  /** Given, a rival trait's name navigates to it. */
  onOpenTrait?: (id: string) => void;
}) {
  const { t } = useTranslation('editor');
  const conflict = world && placeholderId ? pinConflict(world, placeholderId, source) : null;
  if (!conflict || !world) return null;
  const { placeholders } = world;
  const name = (row: PinRow) => {
    const text = <PlaceholderText text={row.name} placeholders={placeholders} />;
    switch (row.source.kind) {
      case 'trait': {
        const id = row.source.id;
        const shown = onOpenTrait ? (
          <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => onOpenTrait(id)}>
            {text}
          </button>
        ) : text;
        return <Trans t={t} i18nKey={($) => $.editor.pinConflictNote.theTrait} components={{ name: <>{shown}</> }} />;
      }
      case 'location': return <Trans t={t} i18nKey={($) => $.editor.pinConflictNote.theLocation} components={{ name: <>{text}</> }} />;
      default: return row.label;
    }
  };
  const rule = (conflict.rule === 'order' && orderRule(source.kind)) || kindRule();
  const rivals = formatListParts(conflict.rivals.map(name), 'unit').map((part, i) => <span key={i}>{part}</span>);
  return (
    <Meta as="p" className="pl-1">
      <Trans
        t={t}
        i18nKey={($) => $.editor.pinConflictNote.alsoPinnedBy}
        values={{ rule }}
        components={{
          rivals: <>{rivals}</>,
          winner: <>{conflict.winner ? name(conflict.winner) : selfName(source.kind)}</>,
        }}
      />
    </Meta>
  );
}

export default PinConflictNote;
