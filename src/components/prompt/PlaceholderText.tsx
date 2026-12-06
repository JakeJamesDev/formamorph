import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Tip } from '@/components/ui/tooltip';
import { usePlacementLetters } from '@/contexts/PlacementLettersContext';
import { placeholderVocabulary } from '@/lib/chipVocabulary';
import { CHIP_TOKEN_ATTR } from '@/lib/editorFieldFocus';
import { hasPlaceholders, parsePlaceholderText, decodePlaceholderToken } from '@/lib/placeholders';
import { chipTokenKey } from '@/lib/promptVariables';
import { cn } from '@/lib/utils';
import type { Placeholder } from '@/types';

/** A chip that resolves to nothing because something it points at is gone — its own placeholder, or a part
 *  its path drills through. The author's label rides along: it is what is left to say what the chip was for. */
const MissingChip = ({ label, className }: { label?: string; className?: string }) => {
  const { t } = useTranslation('game');
  return (
    <Tip tip={t(($) => $.game.promptEditor.missingChip)} labelsChild={false}>
      <span className={cn('mx-0.5 rounded px-1 text-[0.85em] ring-1 ring-destructive/50 text-destructive', className)}>
        {label ? `? ${label}` : '?'}
      </span>
    </Tip>
  );
};

interface Vocabulary {
  placeholders: readonly Placeholder[];
  vocab: ReturnType<typeof placeholderVocabulary>;
  byId: ReadonlyMap<string, Placeholder>;
}

const SharedVocabulary = createContext<Vocabulary | null>(null);

function useVocabulary(placeholders: readonly Placeholder[]): Vocabulary {
  const letters = usePlacementLetters();
  const vocab = useMemo(() => placeholderVocabulary(placeholders, { letters }), [placeholders, letters]);
  const byId = useMemo(() => new Map(placeholders.map((p) => [p.id, p])), [placeholders]);
  return useMemo(() => ({ placeholders, vocab, byId }), [placeholders, vocab, byId]);
}

/**
 * Builds the chip vocabulary once for every {@link PlaceholderText} below it that draws from the same
 * `placeholders`, so a list of rows reads one vocabulary instead of building one per row.
 */
export const PlaceholderVocabularyProvider = ({ placeholders, children }: {
  placeholders: readonly Placeholder[];
  children: ReactNode;
}) => <SharedVocabulary.Provider value={useVocabulary(placeholders)}>{children}</SharedVocabulary.Provider>;

type TextProps = {
  text: string;
  placeholders: readonly Placeholder[];
  /** Applied to each pill, e.g. to shrink them inside an already-small chip. */
  className?: string;
  /** Drop the per-placeholder accent for a muted pill. For text that names something rather than offering
   *  it — a section heading — where a colored pill would read as a chip waiting to be placed. */
  neutral?: boolean;
};

/**
 * Authored text with its placeholders drawn as chips rather than spelled out — for the read-only surfaces
 * that show a name: the editor trees, the flat item lists, and a committed alias or keyword.
 *
 * A pill reads exactly as the chip in the open field does — the placement's own label, or the placeholder's
 * name with its letter — so a row and the field it opens agree on what a thing is called. What the chip
 * will become, and its mode, go in the tooltip. Colors are the same per-placeholder accents the palette
 * uses, so a pill and the chip you inserted match.
 *
 * A chip whose definition was deleted renders a red `?`, and so does one that drills through a part that
 * was deleted — either way the chip resolves to nothing. Deliberately unlike {@link describePlaceholders},
 * which resolves the same case to `''` because a text surface has nowhere to hang the explanation.
 *
 * Text with no chips renders as plain text and costs one regex test, so this is safe to use for every row.
 */
const PlaceholderText = ({ text, ...rest }: TextProps) => (
  !text || !hasPlaceholders(text) ? <>{text}</> : <Chips text={text} {...rest} />
);

const Chips = (props: TextProps) => {
  const shared = useContext(SharedVocabulary);
  return shared?.placeholders === props.placeholders
    ? <ChipRun text={props.text} className={props.className} neutral={props.neutral} {...shared} />
    : <OwnChips {...props} />;
};

const OwnChips = ({ placeholders, ...rest }: TextProps) => {
  const vocabulary = useVocabulary(placeholders);
  return <ChipRun {...rest} {...vocabulary} />;
};

const ChipRun = ({ text, className, neutral, vocab, byId }: Omit<TextProps, 'placeholders'> & Vocabulary) => {
  return (
    <>
      {parsePlaceholderText(text).map((seg, i): ReactNode => {
        if (seg.type === 'text') return <span key={i}>{seg.value}</span>;
        const decoded = decodePlaceholderToken(seg.token);
        const ph = decoded && byId.get(decoded.id);
        // The Persona Name chip needs no definition, so it is never a missing one.
        if (!vocab.fixed?.(seg.token)) {
          // A chip whose definition is gone: say so rather than rendering nothing, which is what the plain-text
          // form does and what makes a broken reference invisible in a list.
          if (!ph) return <MissingChip key={i} label={decoded?.label} className={className} />;
          // A step naming a placeholder that is gone strands the chip exactly as a gone root does — the same
          // reading the Bench's dangling-reference rule takes.
          if ((decoded.path ?? []).some((s) => s.kind === 'val' && !byId.has(s.ref))) {
            return <MissingChip key={i} label={decoded.label} className={className} />;
          }
        }
        // The whole path, so a part and a root of the same name never read alike. Pathless, this is the name.
        const name = vocab.label(seg.token);
        return (
          // Inline in a row's label, dozens to a list: no tab stop, matching the chips it reads as.
          <Tip key={i} tip={`${name} — ${vocab.hint?.(seg.token) ?? ''}`} labelsChild={false}>
            <span
              // Carries its token like the in-field chip does, so a find-bar hit on a chip in a keyword or
              // alias list can be ringed the way one in a prose field is.
              {...{ [CHIP_TOKEN_ATTR]: chipTokenKey(seg.token) }}
              className={cn('mx-0.5 rounded px-1 text-[0.85em] font-medium', neutral && 'bg-muted-foreground/20', className)}
              style={neutral ? undefined : { backgroundColor: vocab.color(seg.token), color: '#000' }}
            >
              {vocab.display?.(seg.token) ?? name}
            </span>
          </Tip>
        );
      })}
    </>
  );
};

export default PlaceholderText;
