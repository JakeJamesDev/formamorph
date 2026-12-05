import { useMemo, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Check, Info, Lock } from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Hint } from '@/components/ui/typography';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { choiceRowClass } from './setupChoiceRow';
import { cn } from '@/lib/utils';
import { gateOf, type GateStates, type GroupPickState } from '@/lib/traitGates';
import type { OwnerId } from '@/lib/scope';
import { gateLine } from '@/lib/traitGateLine';
import { isAlwaysOn, isDormant, isShown } from '@/lib/traitEffects';
import { statRowSide } from '@/lib/traitTree';
import { traitAvatarChanges } from '@/lib/avatarChanges';
import { AvatarChangeIcon } from './AvatarChangeIcon';
import { ChangeList } from './modifiers/ChangeList';
import type { Stat, Trait, TraitGroup, TraitStatRow } from '@/types';
import { traitStatRows } from '@/lib/traitRows';
import { readoutUnit } from '@/lib/regenUnits';
import { formatList } from '@/i18n/formatLocale';
import type { CascadeReason } from '@/lib/cascadeReason';

/** What the last selection change turned off, by name, and the pick that caused it; or, after a Preset click,
 *  the value applied, the traits it turned on and off, and the rows it could not apply or set. */
export type TraitCascade =
  | { kind?: 'cascade'; off: string[]; because: CascadeReason }
  | {
    kind: 'preset'; value: string; on: string[]; off: string[];
    /** The persona and Starting Location the click changed to; absent when unchanged. */
    persona?: string; location?: string;
    traitsNotApplied: string[]; notSet: string[];
  };

const LISTED_NAMES = 6;

/** Names joined as a list, the rest counted after the first six (Q30). */
const listedNames = (names: readonly string[]) => (names.length > LISTED_NAMES
  ? formatList([...names.slice(0, LISTED_NAMES), i18n.t(($) => $.game.setupTraits.moreNames, { count: names.length - LISTED_NAMES })])
  : formatList(names));

function PresetLines({ cascade }: { cascade: Extract<TraitCascade, { kind: 'preset' }> }) {
  const { t } = useTranslation('game');
  const line = (sentence: ReactNode, names: readonly string[]) => (names.length ? <> {sentence}</> : null);
  return (
    <>
      <Trans t={t} i18nKey={($) => $.game.setupTraits.applied} components={{ value: <strong>{cascade.value}</strong> }} />
      {line(<Trans t={t} i18nKey={($) => $.game.setupTraits.turnedOn} components={{ value: <strong>{listedNames(cascade.on)}</strong> }} />, cascade.on)}
      {line(<Trans t={t} i18nKey={($) => $.game.setupTraits.turnedOff} components={{ value: <strong>{listedNames(cascade.off)}</strong> }} />, cascade.off)}
      {cascade.persona && <> <Trans t={t} i18nKey={($) => $.game.setupTraits.personaSet} components={{ value: <strong>{cascade.persona}</strong> }} /></>}
      {cascade.location && <> <Trans t={t} i18nKey={($) => $.game.setupTraits.locationSet} components={{ value: <strong>{cascade.location}</strong> }} /></>}
      {line(<Trans t={t} i18nKey={($) => $.game.setupTraits.couldntApply} components={{ value: <strong>{listedNames(cascade.traitsNotApplied)}</strong> }} />, cascade.traitsNotApplied)}
      {line(<Trans t={t} i18nKey={($) => $.game.setupTraits.couldntSet} components={{ value: <strong>{listedNames(cascade.notSet)}</strong> }} />, cascade.notSet)}
    </>
  );
}

/** The banner after a selection change turns gated traits off, or after a Preset click. It renders last in its
 *  scroll host and sticks to the host's bottom edge, so the rows above it never move when it appears. */
export function TraitCascadeNotice({ cascade, onDismiss }: { cascade: TraitCascade; onDismiss: () => void }) {
  const { t } = useTranslation('game');
  return (
    <div
      role="status"
      className="sticky bottom-0 z-10 mt-4 flex items-start gap-2 rounded-lg border bg-background p-3 text-helper shadow-md animate-in fade-in slide-in-from-bottom-1 motion-reduce:animate-none"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
      <span className="flex-1">
        {cascade.kind === 'preset' ? <PresetLines cascade={cascade} />
          : <CascadeLine off={cascade.off} because={cascade.because} />}
      </span>
      <Button type="button" variant="ghost" size="sm" className="-my-1 h-7" onClick={onDismiss}>{t(($) => $.game.setupTraits.dismiss)}</Button>
    </div>
  );
}

/** The cascade sentence, one whole sentence per reason kind. */
function CascadeLine({ off, because }: { off: string[]; because: CascadeReason }) {
  const { t } = useTranslation('game');
  const names = <strong>{formatList(off)}</strong>;
  switch (because.kind) {
    case 'name':
      return <Trans t={t} i18nKey={($) => $.game.setupTraits.turnedOffBecause} components={{ names, because: <>{because.name}</> }} />;
    case 'itemChange':
      return <Trans t={t} i18nKey={($) => $.game.setupTraits.turnedOffItemChange} components={{ names }} />;
    case 'worldChange':
      return <Trans t={t} i18nKey={($) => $.game.setupTraits.turnedOffWorldChange} components={{ names }} />;
    case 'personaChange':
      return <Trans t={t} i18nKey={($) => $.game.setupTraits.turnedOffPersonaChange} components={{ names }} />;
    case 'worldOptionChange':
      return <Trans t={t} i18nKey={($) => $.game.setupTraits.turnedOffWorldOptionChange} components={{ names }} />;
    case 'script':
      return <Trans t={t} i18nKey={($) => $.game.setupTraits.turnedOffScript} components={{ names }} />;
  }
}

/**
 * One trait category of the setup screen: its heading, the Player-Facing Descriptions of the groups it
 * sits in, and its traits with their stat changes. A max-one category is a radio choice; a full category with
 * a larger max disables its unchecked rows. A short category says how many more picks it needs. An active
 * Automatic trait shows checked with no control. A dormant one and a Hidden one don't show.
 */
export function SetupTraitList({
  name, groups, traits, picks, stats, selectedTraits, resolveText, resolveTraitText, onTraitSelect,
  ownerId = null, ownStats, gates, cascade, onDismissCascade, heading, avatarInUse = false,
}: {
  name: string;
  /** Replaces the eyebrow and the name heading. */
  heading?: ReactNode;
  /** The groups from the root down to this category's own. */
  groups: TraitGroup[];
  /** This category's traits, in authored order. */
  traits: Trait[];
  /** The category's own group's pick state for this owner; absent for traits outside any group. */
  picks?: GroupPickState | null;
  stats: Stat[];
  /** The owner's picks. */
  selectedTraits: readonly string[];
  resolveText: (text: string) => string;
  resolveTraitText: (trait: Trait, text: string) => string;
  /** The player's pick of one of this owner's traits. */
  onTraitSelect: (traitId: string, ownerId: OwnerId) => void;
  /** The owner whose traits these are; global scope by default. */
  ownerId?: OwnerId;
  /** An entity owner's own stats, which its trait rows move by id. */
  ownStats?: readonly Stat[];
  /** Each owner's gates; absent shows every trait open. */
  gates?: GateStates;
  cascade?: TraitCascade | null;
  onDismissCascade?: () => void;
  /** Whether the list owner's Avatar is in use, which shows the Avatar icon on traits that change it. */
  avatarInUse?: boolean;
}) {
  const { t } = useTranslation('game');
  // The stat a change moves: a global trait's moves a global stat, and an entity's as its row routes.
  const statOf = useMemo(() => {
    const global = new Map(stats.map((stat) => [stat.id, stat]));
    if (ownerId === null) return (change: TraitStatRow) => global.get(change.statId);
    const own = new Map((ownStats ?? []).map((stat) => [stat.id, stat]));
    const ownIds = new Set(own.keys());
    const globalIds = new Set(global.keys());
    return (change: TraitStatRow) => {
      const side = statRowSide(change, ownIds, globalIds);
      return side === 'own' ? own.get(change.statId) : side === 'global' ? global.get(change.statId) : undefined;
    };
  }, [stats, ownerId, ownStats]);
  const radio = picks?.max === 1;
  const needed = picks ? picks.min - picks.count : 0;
  const shown = traits.filter((trait) => isShown(trait, selectedTraits));
  const selectedRadio = shown.find((trait) => !isAlwaysOn(trait) && selectedTraits.includes(trait.id))?.id;
  // A max-one group's active Automatic trait can't be swapped out.
  const fixedRadio = radio && traits.some((trait) => isAlwaysOn(trait) && !isDormant(trait, selectedTraits));
  const rows = shown.map((trait) => {
    const selected = selectedTraits.includes(trait.id);
    const fixed = isAlwaysOn(trait);
    const gate = gates && gateOf(gates, ownerId, trait.id);
    const locked = gate?.unlocked === false;
    const disabled = locked || (!selected && (radio ? fixedRadio : !!picks?.full));
    const line = gateLine(gate);
    const description = resolveTraitText(trait, trait.playerDescription ?? '').trim();
    const changes = traitStatRows(trait)
      .map((change) => ({ change, stat: statOf(change) }))
      .filter((row): row is { change: TraitStatRow; stat: Stat } => row.stat !== undefined && row.stat.hidden !== true);
    // The whole framed row is the label, so every point that highlights on hover also toggles.
    // eslint-disable-next-line i18next/no-literal-string -- element tag names
    const Row = fixed ? 'div' : 'label';
    return (
      <Row
        key={trait.id}
        htmlFor={fixed ? undefined : `setup-trait-${trait.id}`}
        className={cn(choiceRowClass(selected), fixed && 'cursor-default', disabled && 'cursor-not-allowed opacity-60 hover:border-border hover:bg-card')}
      >
        {fixed ? (
          <Check role="img" aria-label={t(($) => $.game.setupTraits.automatic)} className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        ) : radio ? (
          <RadioGroupItem
            id={`setup-trait-${trait.id}`}
            value={trait.id}
            aria-label={trait.name}
            disabled={disabled}
            className="mt-0.5 shrink-0"
            onClick={(event) => {
              if (selected) {
                event.preventDefault();
                onTraitSelect(trait.id, ownerId);
              }
            }}
          />
        ) : (
          <Checkbox
            id={`setup-trait-${trait.id}`}
            checked={selected}
            disabled={disabled}
            aria-label={trait.name}
            className="mt-0.5 shrink-0"
            onCheckedChange={() => onTraitSelect(trait.id, ownerId)}
          />
        )}
        <span className="block min-w-0 flex-1">
          <strong className="flex items-center gap-2 text-label font-semibold">
            {trait.name}
            {locked && <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />}
            <AvatarChangeIcon names={traitAvatarChanges(trait)} inUse={avatarInUse} />
          </strong>
          {description && <span className="mt-1 block text-helper text-muted-foreground">{description}</span>}
          {line && (
            <span className={cn('mt-1 block text-meta', locked ? 'text-foreground' : 'text-muted-foreground')}>{line}</span>
          )}
          <ChangeList
            label={t(($) => $.game.setupTraits.changes, { name: trait.name })}
            className="mt-1"
            changes={changes.map(({ change, stat }, index) => ({
              key: String(index), kind: 'stat' as const, statName: resolveTraitText(trait, stat.name), facet: change.facet, amount: change.amount, ...readoutUnit(change.facet, stat),
            }))}
          />
        </span>
      </Row>
    );
  });

  return (
    <>
      {heading ?? (
        <>
          <p className="mb-1 text-meta font-medium tracking-wide text-muted-foreground">{t(($) => $.game.setupTraits.startingTraits)}</p>
          <h2 className="mb-3 text-heading font-semibold">{name}</h2>
        </>
      )}
      {groups.map((group) => group.playerDescription?.trim() && (
        <div key={group.id} className="mb-2 max-w-3xl text-helper text-muted-foreground">
          <MarkdownRenderer text={resolveText(group.playerDescription)} />
        </div>
      ))}
      <fieldset className="mt-4 min-w-0">
        <legend className="sr-only">{t(($) => $.game.setupTraits.choices, { name })}</legend>
        {radio ? (
          <RadioGroup
            value={selectedRadio ?? ''}
            onValueChange={(traitId) => onTraitSelect(traitId, ownerId)}
            className="grid min-w-0 gap-3 xl:grid-cols-2"
          >
            {rows}
          </RadioGroup>
        ) : (
          <div className="grid min-w-0 gap-3 xl:grid-cols-2">{rows}</div>
        )}
      </fieldset>
      {needed > 0 && <Hint className="mt-3">{t(($) => $.game.setupTraits.chooseMore, { count: needed })}</Hint>}
      {cascade && onDismissCascade && <TraitCascadeNotice cascade={cascade} onDismiss={onDismissCascade} />}
    </>
  );
}
