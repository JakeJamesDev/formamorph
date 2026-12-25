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
import { MENU_ROW_NAME, MenuLevel } from './OwnerPicker';
import { useModifierWorld } from './modifierWorld';

/** One When the menu asks for first, with its hint. */
export interface AddModifierWhen<W extends string> {
  value: W;
  label: string;
  hint: string;
}

/** Every kind a row list can add: the Modifier rows', and a Skill's Remove Effects. */
export type AddRowKind = ModifierRow['kind'] | 'removeEffects';

/** Whether a new row of `kind` names an Effect. */
const needsEffect = (kind: AddRowKind) => kind === 'effect' || kind === 'removeEffects';

/** The menu row that adds one row of `kind`. */
function addKindLabel(t: TFunction<'editor'>, kind: AddRowKind): string {
  switch (kind) {
    case 'stat': return t(($) => $.editor.addModifierMenu.addStat);
    case 'trait': return t(($) => $.editor.addModifierMenu.addTrait);
    case 'effect': return t(($) => $.editor.addModifierMenu.addEffect);
    case 'body': return t(($) => $.editor.addModifierMenu.addBody);
    case 'skill': return t(($) => $.editor.addModifierMenu.addSkill);
    case 'removeEffects': return t(($) => $.editor.addModifierMenu.removeEffects);
  }
}

/**
 * "Add a modifier…": a muted token that opens the kinds to add. With `whens`, the When comes first and the kinds
 * follow behind a Back row. A kind that names an Effect or a Skill waits for one; Add Body shows with a Body and once
 * per When.
 */
export function AddModifierMenu<W extends string, K extends AddRowKind>({ whens, kinds, offers, hasBody, onAdd, onOpenEffects, onOpenSkills, label }: {
  whens?: readonly AddModifierWhen<W>[];
  /** The kinds to offer. */
  kinds: readonly K[];
  /** Whether `when` takes a row of `kind`; absent, every When takes every kind. */
  offers?: (kind: K, when: W | undefined) => boolean;
  /** Whether the rows of `when` (or the list, without Whens) already hold a Body row. For a list that offers one. */
  hasBody?: (when: W | undefined) => boolean;
  onAdd: (kind: K, when: W | undefined) => void;
  /** Opens the World Editor's Effects tab; absent, the line names it without a link. */
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab; absent, the line names it without a link. */
  onOpenSkills?: () => void;
  /** The token's text, in place of "Add a modifier…". */
  label?: string;
}) {
  const { t } = useTranslation('editor');
  const { effects, bodies, skills } = useModifierWorld();
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState<AddModifierWhen<W> | null>(null);
  const [from, setFrom] = useState<SlideFrom>(null);
  const drill = (next: AddModifierWhen<W> | null) => { setWhen(next); setFrom(next ? 'right' : 'left'); };
  const setMenuOpen = (next: boolean) => {
    setOpen(next);
    if (!next) { setWhen(null); setFrom(null); }
  };

  /** The tab name in the line under the kinds: a link that closes the menu, or bold text with nowhere to go. */
  const tabLink = (onOpen: (() => void) | undefined) => (onOpen
    ? <Button variant="link" className="h-auto p-0 text-meta font-semibold" onClick={() => { setMenuOpen(false); onOpen(); }} />
    : <b />);

  const kindRows = (picked: W | undefined): ReactNode => {
    const shown = kinds.filter((kind) => offers?.(kind, picked) ?? true);
    return (
      <>
        {shown.map((kind) => {
          if (kind === 'body' && !bodies.length) return null;
          const disabled = needsEffect(kind) && !effects.length ? t(($) => $.editor.addModifierMenu.noEffectsYet)
            : kind === 'skill' && !skills.length ? t(($) => $.editor.addModifierMenu.noSkillsYet)
            : kind === 'body' && hasBody?.(picked) ? t(($) => $.editor.addModifierMenu.hasBody) : undefined;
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
        {shown.some(needsEffect) && !effects.length && (
          <p className="px-2 pb-1 pt-1 text-meta text-muted-foreground">
            <Trans
              t={t}
              i18nKey={($) => $.editor.addModifierMenu.addEffectsOnTab}
              components={{ effects: tabLink(onOpenEffects), b: <b /> }}
            />
          </p>
        )}
        {shown.some((kind) => kind === 'skill') && !skills.length && (
          <p className="px-2 pb-1 pt-1 text-meta text-muted-foreground">
            <Trans t={t} i18nKey={($) => $.editor.entitySkillsField.addSkillsOnTab} components={{ skills: tabLink(onOpenSkills), b: <b /> }} />
          </p>
        )}
      </>
    );
  };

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
        <button type="button" className={cn(MUTED_SENTENCE_TOKEN_CLASS, 'text-label')}>{label ?? t(($) => $.editor.addModifierMenu.addModifier)}</button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} className="w-72 p-1">{content}</PopoverContent>
    </Popover>
  );
}
