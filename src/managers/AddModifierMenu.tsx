import { useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MUTED_SENTENCE_TOKEN_CLASS } from '@/components/ui/sentence-token';
import { DrillSlide, type SlideFrom } from '@/components/DrillSlide';
import { MENU_ROW } from '@/components/menuRow';
import { cn } from '@/lib/utils';
import type { ModifierRow } from '@/types';
import { MODIFIER_KINDS } from './ModifierSentence';
import { MENU_ROW_NAME, MenuLevel } from './OwnerPicker';
import { useModifierWorld } from './modifierWorld';

/** One When the menu asks for first, with its hint. */
export interface AddModifierWhen<W extends string> {
  value: W;
  label: string;
  hint: string;
}

/** The menu row that adds one modifier of `kind`. */
function addKindLabel(t: TFunction<'editor'>, kind: ModifierRow['kind']): string {
  switch (kind) {
    case 'stat': return t(($) => $.editor.addModifierMenu.addStat);
    case 'trait': return t(($) => $.editor.addModifierMenu.addTrait);
    case 'effect': return t(($) => $.editor.addModifierMenu.addEffect);
    case 'body': return t(($) => $.editor.addModifierMenu.addBody);
  }
}

/**
 * "Add a modifier…": a muted token that opens the kinds to add. With `whens`, the When comes first and the kinds
 * follow behind a Back row. Add Effect waits for an Effect; Add Body shows with a Body and once per When.
 */
export function AddModifierMenu<W extends string>({ whens, kinds = MODIFIER_KINDS, hasBody, onAdd, onOpenEffects }: {
  whens?: readonly AddModifierWhen<W>[];
  kinds?: readonly ModifierRow['kind'][];
  /** Whether the rows of `when` (or the list, without Whens) already hold a Body row. */
  hasBody: (when: W | undefined) => boolean;
  onAdd: (kind: ModifierRow['kind'], when: W | undefined) => void;
  /** Opens the World Editor's Effects tab; absent, the line names it without a link. */
  onOpenEffects?: () => void;
}) {
  const { t } = useTranslation('editor');
  const { effects, bodies } = useModifierWorld();
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState<AddModifierWhen<W> | null>(null);
  const [from, setFrom] = useState<SlideFrom>(null);
  const drill = (next: AddModifierWhen<W> | null) => { setWhen(next); setFrom(next ? 'right' : 'left'); };
  const setMenuOpen = (next: boolean) => {
    setOpen(next);
    if (!next) { setWhen(null); setFrom(null); }
  };

  const kindRows = (picked: W | undefined): ReactNode => (
    <>
      {kinds.map((kind) => {
        if (kind === 'body' && !bodies.length) return null;
        const disabled = kind === 'effect' && !effects.length ? t(($) => $.editor.addModifierMenu.noEffectsYet)
          : kind === 'body' && hasBody(picked) ? t(($) => $.editor.addModifierMenu.hasBody) : undefined;
        return (
          <button
            key={kind} type="button" className={MENU_ROW} disabled={!!disabled}
            onClick={() => { onAdd(kind, picked); setMenuOpen(false); }}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden />
            <span className={MENU_ROW_NAME}>{addKindLabel(t, kind)}</span>
            {disabled && <span className="text-meta text-muted-foreground">{disabled}</span>}
          </button>
        );
      })}
      {kinds.includes('effect') && !effects.length && (
        <p className="px-2 pb-1 pt-1 text-meta text-muted-foreground">
          <Trans
            t={t}
            i18nKey={($) => $.editor.addModifierMenu.addEffectsOnTab}
            components={{
              effects: onOpenEffects
                ? <Button variant="link" className="h-auto p-0 text-meta font-semibold" onClick={() => { setMenuOpen(false); onOpenEffects(); }} />
                : <b />,
              b: <b />,
            }}
          />
        </p>
      )}
    </>
  );

  let content: ReactNode;
  if (!whens) content = <DrillSlide from={from}>{kindRows(undefined)}</DrillSlide>;
  else if (when) {
    content = (
      <MenuLevel levelKey={when.value} from={from} label={when.label} back={{ label: when.label, onBack: () => drill(null) }}>
        {kindRows(when.value)}
      </MenuLevel>
    );
  } else {
    content = (
      <DrillSlide key="whens" from={from}>
        {whens.map((entry) => (
          <button key={entry.value} type="button" className={cn(MENU_ROW, 'items-start')} onClick={() => drill(entry)}>
            <span className={MENU_ROW_NAME}>
              <span className="block">{entry.label}</span>
              <span className="block text-meta text-muted-foreground">{entry.hint}</span>
            </span>
            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        ))}
      </DrillSlide>
    );
  }

  return (
    <Popover open={open} onOpenChange={setMenuOpen}>
      <PopoverTrigger asChild pressOpen>
        <button type="button" className={cn(MUTED_SENTENCE_TOKEN_CLASS, 'text-label')}>{t(($) => $.editor.addModifierMenu.addModifier)}</button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} className="w-72 p-1">{content}</PopoverContent>
    </Popover>
  );
}
