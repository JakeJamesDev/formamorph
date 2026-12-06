import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ListFilter } from 'lucide-react';
import { Chip } from '@/components/Chip';
import { chipTokenKey } from '@/lib/promptVariables';
import { CHIP_TOKEN_ATTR } from '@/lib/editorFieldFocus';
import { tintMarkStyle, TINT_MARK_CLASS } from '@/lib/previewTint';
import { Tip } from '@/components/ui/tooltip';
import type { ChipVocabulary } from '@/lib/chipVocabulary';
import BuiltinMark from './BuiltinMark';
import BlueprintMark from './BlueprintMark';

/**
 * One chip token drawn as its pill: the shared chip shape, the vocabulary's accent, and the
 * `Name (Variant)` label composition.
 *
 * Presentational and read-only — the editor wraps it in the Chip Options trigger, the drag handle and the remove (×);
 * the Request Anatomy wraps it in a button onto the editor. Both render this, so a chip cannot read one
 * way in the field the player typed it into and another in the request it produced.
 *
 * Refs and unknown props pass through to the outer span, since the editor hands it straight to a Radix
 * `asChild` trigger.
 */

// `vocab` is also an RDFa span attribute, so it is dropped from the passthrough rather than shadowed.
export interface TokenChipProps extends Omit<ComponentPropsWithoutRef<'span'>, 'title' | 'children' | 'vocab'> {
  token: string;
  vocab: ChipVocabulary;
  /** Skip the vocabulary's accent and wear the chip's neutral chrome. The Request Anatomy's face: there
   *  the template prose is the content, so a chip reads as a quiet placeholder, not a highlight. */
  neutral?: boolean;
  /** Hover text, where the caller has something to say the vocabulary does not (a jump destination). */
  tip?: string;
  onRemove?: (label: string) => void;
  grabbable?: boolean;
  /** Display the placement's conditional text in the editor. */
  showAffixes?: boolean;
  startsOnEmptyLine?: boolean;
}

/** A label after a leading icon. The pill takes its baseline from its first baseline item, so the text sets it, not the icon. */
const MarkedLabel = ({ children }: { children: ReactNode }) => <span className="self-baseline">{children}</span>;

/** The sign of an Only With pick, after the label. The tip names the picks and gives the glyph its name. */
const FilterGlyph = ({ picks }: { picks: string }) => (
  <Tip tip={picks}>
    <span role="img" data-chip-filter="" className="inline-flex self-center"><ListFilter className="h-3 w-3" aria-hidden /></span>
  </Tip>
);

export const TokenChip = forwardRef<HTMLSpanElement, TokenChipProps>(function TokenChip(
  { token, vocab, neutral, tip, onRemove, grabbable, showAffixes, startsOnEmptyLine = true, className, ...rest },
  ref,
) {
  const { t } = useTranslation('game');
  const color = neutral ? undefined : vocab.color(token);
  // Reflect the mode in the chip text so it's readable at a glance, not only in Chip Options.
  const variantLabel = vocab.variantLabel(token);
  const name = vocab.label(token);
  const shown = vocab.display?.(token) ?? (variantLabel ? t(($) => $.game.promptEditor.chip.withVariant, { name, variant: variantLabel }) : name);
  // What the chip will become, for the tooltip — the label already says which placeholder it is.
  const hint = vocab.hint?.(token);
  const onlyWithPicks = vocab.onlyWith(token);
  const labelContent = vocab.builtin?.(token)
    ? <><BuiltinMark /><MarkedLabel>{vocab.display?.(token) ?? name}</MarkedLabel></>
    : vocab.blueprint?.(token) ? <><BlueprintMark /><MarkedLabel>{shown}</MarkedLabel></> : shown;
  const affixes = showAffixes ? vocab.affixes(token) : null;
  const header = showAffixes ? vocab.headerBoundaries?.(token) : null;
  const hasAffixes = !!(header || affixes?.pre || affixes?.post);
  const affixText = (value: string, emptyLine: boolean) => value.split(/(\r?\n)/).map((part, index) => {
    if (/^\r?\n$/.test(part)) {
      const showMarker = emptyLine;
      emptyLine = true;
      return showMarker ? (
        <span key={index} data-affix-newline="" aria-hidden="true">
          <Tip tip={t(($) => $.game.promptEditor.chip.affixTip, { name })} labelsChild={false}>
            <mark className={`${TINT_MARK_CLASS} cursor-pointer before:content-['↵'] before:select-none`} style={tintMarkStyle(color)} />
          </Tip>
          {part}
        </span>
      ) : part;
    }
    if (!part.trim()) return part;
    emptyLine = false;
    return (
      <Tip key={index} tip={t(($) => $.game.promptEditor.chip.affixTip, { name })} labelsChild={false}>
        <mark className={`${TINT_MARK_CLASS} cursor-pointer`} style={tintMarkStyle(color)}>{part}</mark>
      </Tip>
    );
  });
  return (
    <span
      ref={ref}
      {...{ [CHIP_TOKEN_ATTR]: chipTokenKey(token) }}
      {...rest}
      className={className ?? `${hasAffixes ? 'inline' : 'inline-block'} align-baseline`}
    >
      {header && affixText(header.pre, startsOnEmptyLine)}
      {affixes?.pre && affixText(affixes.pre, header ? true : startsOnEmptyLine)}
      <Chip
        label={onlyWithPicks ? <>{labelContent}<FilterGlyph picks={onlyWithPicks} /></> : labelContent}
        removeLabel={name}
        tip={tip ?? (hint ? `${name} — ${hint}` : undefined)}
        onRemove={onRemove}
        grabbable={grabbable}
        style={color ? { backgroundColor: color, color: '#000' } : undefined}
      />
      {affixes?.post && affixText(affixes.post, false)}
      {header?.post && affixText(header.post, false)}
    </span>
  );
});
