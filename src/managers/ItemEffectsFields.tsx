import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { i18n } from '@/i18n/instance';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { itemTraitOptions } from '@/lib/items';
import { TURN_TIME_UNITS, joinTurnHours, splitTurnHours, type TurnTimeUnit } from '@/lib/gameClock';
import { useModifierWorld } from './modifierWorld';
import { REGEN_UNIT_LABELS, REGEN_UNITS } from '@/lib/regenUnits';
import type { BodyPick, ItemEffectDuration, ItemStatFacet, RegenUnit, Stat, Trait } from '@/types';

/** The facets a stat row can move, as its Select names them, and a trigger width that fits the longest. */
export interface FacetSet {
  choices: readonly { value: ItemStatFacet; label: string }[];
  width: string;
}

const FACETS: FacetSet = {
  choices: [
    { value: 'value', get label() { return i18n.t(($) => $.editor.itemEffectsFields.facetValue); } },
    { value: 'min', get label() { return i18n.t(($) => $.editor.itemEffectsFields.facetMin); } },
    { value: 'max', get label() { return i18n.t(($) => $.editor.itemEffectsFields.facetMax); } },
    { value: 'regen', get label() { return i18n.t(($) => $.editor.itemEffectsFields.facetRegen); } },
  ],
  width: 'w-28',
};

/** A time unit's name, singular when `count` is one. */
function unitLabel(t: TFunction<'editor'>, unit: TurnTimeUnit, count: number): string {
  switch (unit) {
    case 'minutes': return t(($) => $.editor.itemEffectsFields.unitMinutes, { count });
    case 'hours': return t(($) => $.editor.itemEffectsFields.unitHours, { count });
    case 'days': return t(($) => $.editor.itemEffectsFields.unitDays, { count });
    case 'weeks': return t(($) => $.editor.itemEffectsFields.unitWeeks, { count });
  }
}

/** The pick with no duration of its own: the Effect's, or none. */
// eslint-disable-next-line no-restricted-syntax -- a Select value id, not text
const EFFECT_DURATION = 'effect';

/** A duration: Instant, Until Removed (`permanent`), or an amount of story time (Q7). With `inherit`, also the Effect's own
 *  duration (`undefined`). `choices` narrows the list: `plain` offers only Instant, labeled Permanent, and reads
 *  `undefined` as it; `time` offers `inherit` and the time units alone. `label` names it in place of Duration. */
export function DurationField({ value, onChange, frame, inherit, choices, label }: {
  value: ItemEffectDuration | undefined; onChange: (duration: ItemEffectDuration | undefined) => void; frame: ReturnType<typeof fieldFrame>;
  inherit?: string;
  choices?: 'plain' | 'time';
  label?: string;
}) {
  const plain = choices === 'plain';
  const { t } = useTranslation('editor');
  const hours = value?.kind === 'time' ? value.hours : null;
  const [draft, setDraft] = useState(() => ({ hours, ...splitTurnHours(hours ?? 1) }));
  // A change from elsewhere (undo, another row) replaces the draft.
  if (draft.hours !== hours) setDraft({ hours, ...splitTurnHours(hours ?? 1) });
  const edit = (patch: Partial<Pick<typeof draft, 'amount' | 'unit'>>) => {
    const merged = { ...draft, ...patch };
    const next = joinTurnHours(merged.amount, merged.unit);
    const usable = next !== null && next > 0 ? next : null;
    setDraft({ ...merged, hours: usable ?? draft.hours });
    if (usable !== null) onChange({ kind: 'time', hours: usable });
  };
  const picked = inherit && !value ? EFFECT_DURATION : hours === null ? value?.kind ?? (plain ? 'instant' : 'permanent') : draft.unit;
  const pick = (v: string) => {
    if (v === EFFECT_DURATION || (plain && v === 'instant')) onChange(undefined);
    else if (v === 'permanent' || v === 'instant') onChange({ kind: v });
    else edit({ unit: v as TurnTimeUnit });
  };
  return (
    <>
      <Select value={picked} onValueChange={pick}>
        <SelectTrigger className={inherit ? 'w-44' : 'w-32'} aria-label={label ?? t(($) => $.editor.itemEffectsFields.duration)} {...frame}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {inherit && <SelectItem value={EFFECT_DURATION}>{inherit}</SelectItem>}
          {choices !== 'time' && <SelectItem value="instant">{plain ? t(($) => $.editor.itemEffectsFields.permanent) : t(($) => $.editor.itemEffectsFields.instant)}</SelectItem>}
          {!choices && <SelectItem value="permanent">{t(($) => $.editor.itemEffectsFields.untilRemoved)}</SelectItem>}
          {TURN_TIME_UNITS.map((unit) => (
            <SelectItem key={unit} value={unit}>{unitLabel(t, unit, Number(draft.amount))}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hours !== null && (
        <WorldInput
          // eslint-disable-next-line i18next/no-literal-string -- an input step keyword, not text
          type="number" min={0} step="any" aria-label={t(($) => $.editor.itemEffectsFields.durationAmount)} className="w-20"
          value={draft.amount} onChange={(e) => edit({ amount: e.target.value })}
        />
      )}
    </>
  );
}

/** Each entity's own stats under its name, every stat id once (Q108). */
export function useStatOwners() {
  const { statOwners: owners } = useModifierWorld();
  return useMemo(() => ({ owners, known: new Map<string, Stat>(owners.flatMap((o) => o.stats.map((s) => [s.id, s]))) }), [owners]);
}

/** The pick of no stat. */
// eslint-disable-next-line no-restricted-syntax -- a Select value id, not text
const NO_STAT = 'none:';

/** Each entity's own stats as a stat picker lists them, grouped by entity. */
export function StatOptions() {
  const { label } = useModifierWorld();
  const { owners } = useStatOwners();
  return owners.map((owner) => (
    <SelectGroup key={owner.id}>
      <SelectLabel>{label(owner.name)}</SelectLabel>
      {owner.stats.map((s) => <SelectItem key={s.id} value={s.id}>{label(s.name)}</SelectItem>)}
    </SelectGroup>
  ));
}

/** A stat picker over each entity's own stats, grouped by entity. With `none`, that choice leads and picks `''`. */
export function StatSelect({ statId, onChange, frame, none, ariaLabel, className = 'w-44', missing }: {
  statId: string; onChange: (statId: string) => void; frame: ReturnType<typeof fieldFrame>; none?: string; ariaLabel?: string;
  className?: string;
  /** What the trigger reads for a stat that is gone, in place of "a stat". */
  missing?: string;
}) {
  const { t } = useTranslation('editor');
  const { label } = useModifierWorld();
  const { known } = useStatOwners();
  const stat = known.get(statId);
  return (
    <Select value={statId || (none ? NO_STAT : undefined)} onValueChange={(v) => onChange(v === NO_STAT ? '' : v)}>
      <SelectTrigger className={className} aria-label={ariaLabel ?? t(($) => $.editor.itemEffectsFields.stat)} {...frame}>
        <SelectValue placeholder={t(($) => $.editor.itemEffectsFields.selectStat)}>{stat ? label(stat.name) : statId ? missing ?? t(($) => $.editor.modifierSentence.aStat) : none}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {none && <SelectItem value={NO_STAT}>{none}</SelectItem>}
        <StatOptions />
      </SelectContent>
    </Select>
  );
}

/** The part of a stat a row moves. */
export function FacetSelect({ facet, facets = FACETS, onChange, frame }: {
  facet: ItemStatFacet;
  facets?: FacetSet;
  onChange: (facet: ItemStatFacet) => void;
  frame: ReturnType<typeof fieldFrame>;
}) {
  const { t } = useTranslation('editor');
  return (
    <Select value={facet} onValueChange={(v) => onChange(v as ItemStatFacet)}>
      <SelectTrigger className={facets.width} aria-label={t(($) => $.editor.itemEffectsFields.facet)} {...frame}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {facets.choices.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** A row's amount, kept to finite numbers. A blank or partial entry such as "-" stays in the field unsaved. */
export function AmountInput({ amount, onChange, frame, ariaLabel, className = 'w-24' }: {
  amount: number; onChange: (amount: number) => void; frame: ReturnType<typeof fieldFrame>; ariaLabel?: string; className?: string;
}) {
  const { t } = useTranslation('editor');
  const [draft, setDraft] = useState(() => ({ amount, text: String(amount) }));
  // A new amount from the host (a saved edit, undo, another row) replaces the draft.
  if (draft.amount !== amount) setDraft({ amount, text: String(amount) });
  return (
    <WorldInput
      type="number"
      // eslint-disable-next-line i18next/no-literal-string -- an input step keyword, not text
      step="any"
      aria-label={ariaLabel ?? t(($) => $.editor.itemEffectsFields.amount)}
      className={className}
      value={draft.text}
      onChange={(e) => {
        const text = e.target.value;
        const next = text.trim() === '' ? NaN : Number(text);
        setDraft({ ...draft, text });
        if (Number.isFinite(next)) onChange(next);
      }}
      {...frame}
    />
  );
}

/** The span a Regen row's amount reads per. */
export function RegenUnitSelect({ unit, onChange, frame }: { unit: RegenUnit; onChange: (unit: RegenUnit) => void; frame: ReturnType<typeof fieldFrame> }) {
  const { t } = useTranslation('editor');
  return (
    <Select value={unit} onValueChange={(v) => onChange(v as RegenUnit)}>
      <SelectTrigger className="w-28" aria-label={t(($) => $.editor.itemEffectsFields.regenUnit)} {...frame}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {REGEN_UNITS.map((u) => <SelectItem key={u} value={u}>{REGEN_UNIT_LABELS[u]}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** An application's power: a number above 0, blank for 1. Other typed values stay in the field unsaved. */
export function PowerInput({ power, onChange, frame }: { power: number | undefined; onChange: (power: number | undefined) => void; frame: ReturnType<typeof fieldFrame> }) {
  const { t } = useTranslation('editor');
  const [draft, setDraft] = useState(() => ({ power, text: power === undefined ? '' : String(power) }));
  // A change from elsewhere (undo, another row) replaces the draft.
  if (draft.power !== power) setDraft({ power, text: power === undefined ? '' : String(power) });
  return (
    <WorldInput
      // eslint-disable-next-line i18next/no-literal-string -- an input step keyword, not text
      type="number" min={0} step="any" aria-label={t(($) => $.editor.itemEffectsFields.power)} placeholder="1" className="w-20" value={draft.text}
      onChange={(e) => {
        const text = e.target.value;
        const next = text.trim() === '' ? undefined : Number(text);
        const usable = next === undefined || (Number.isFinite(next) && next > 0);
        setDraft({ power: usable ? next : draft.power, text });
        if (usable) onChange(next);
      }}
      {...frame}
    />
  );
}

/** A trait picker over each owner's own traits, every id once, Automatic ones left out (Q117); `ownerId` keeps one owner's. */
export function TraitSelect({ traitId, onChange, frame, ownerId }: {
  traitId: string; onChange: (traitId: string) => void; frame: ReturnType<typeof fieldFrame>; ownerId?: string;
}) {
  const { t } = useTranslation('editor');
  const { traitOwners, traitLabel: label } = useModifierWorld();
  const owners = useMemo(
    () => itemTraitOptions(traitOwners.filter((owner) => ownerId === undefined || owner.id === ownerId)), [traitOwners, ownerId],
  );
  const known = useMemo(() => new Map<string, Trait>(owners.flatMap((o) => o.traits.map((tr) => [tr.id, tr]))), [owners]);
  const trait = known.get(traitId);
  return (
    <Select value={traitId || undefined} onValueChange={onChange}>
      <SelectTrigger className="w-44" aria-label={t(($) => $.editor.itemEffectsFields.trait)} {...frame}>
        <SelectValue placeholder={t(($) => $.editor.itemEffectsFields.selectTrait)}>{trait ? label(trait.name) : traitId}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {owners.map((owner) => (
          <SelectGroup key={owner.id}>
            <SelectLabel>{label(owner.name)}</SelectLabel>
            {owner.traits.map((tr) => <SelectItem key={tr.id} value={tr.id}>{label(tr.name)}</SelectItem>)}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

// eslint-disable-next-line no-restricted-syntax -- a Select value id, not text
const NONE_BODY = 'none:';

/** A Body picker: None, then the world's Bodies. */
export function BodySelect({ pick, onChange, frame, disabled }: {
  pick: BodyPick | undefined; onChange: (pick: BodyPick) => void; frame: ReturnType<typeof fieldFrame>; disabled?: boolean;
}) {
  const { t } = useTranslation('editor');
  const { bodies, label } = useModifierWorld();
  const value = pick ? (pick.kind === 'none' ? NONE_BODY : pick.id) : '';
  return (
    <Select value={value || undefined} onValueChange={(v) => onChange(v === NONE_BODY ? { kind: 'none' } : { kind: 'body', id: v })} disabled={disabled}>
      <SelectTrigger className="w-44" aria-label={t(($) => $.editor.itemEffectsFields.body)} {...frame}>
        <SelectValue placeholder={t(($) => $.editor.itemEffectsFields.selectBody)} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE_BODY}>{t(($) => $.editor.itemEffectsFields.none)}</SelectItem>
        {bodies.map((body) => <SelectItem key={body.id} value={body.id}>{label(body.name)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
