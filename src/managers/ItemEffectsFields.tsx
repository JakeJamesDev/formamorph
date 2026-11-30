import { useMemo, useState } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { resolvedEntityStats } from '@/lib/statLinks';
import { itemTraitOptions } from '@/lib/items';
import { TURN_TIME_UNITS, joinTurnHours, splitTurnHours, type TurnTimeUnit } from '@/lib/gameClock';
import { useRuleSource } from '@/contexts/RuleSourceContext';
import type { BodyPick, ItemEffectDuration, ItemStatFacet, Stat, Trait } from '@/types';

const FACETS: { value: ItemStatFacet; label: string }[] = [
  { value: 'value', label: 'Value' },
  { value: 'min', label: 'Min' },
  { value: 'max', label: 'Max' },
  { value: 'regen', label: 'Regen' },
];

const UNIT_LABELS: Record<TurnTimeUnit, [one: string, many: string]> = {
  minutes: ['Minute', 'Minutes'],
  hours: ['Hour', 'Hours'],
  days: ['Day', 'Days'],
  weeks: ['Week', 'Weeks'],
};

/** The pick that leaves an apply row on the Effect's own duration. */
const EFFECT_DURATION = 'effect';

/** A duration: Instant, Permanent, or an amount of story time (Q7). With `inherit`, also the Effect's own duration (`undefined`).
 *  `plain` leaves Permanent out and reads `undefined` as Instant. */
export function DurationField({ value, onChange, frame, inherit, plain }: {
  value: ItemEffectDuration | undefined; onChange: (duration: ItemEffectDuration | undefined) => void; frame: ReturnType<typeof fieldFrame>;
  inherit?: string;
  plain?: boolean;
}) {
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
        <SelectTrigger className={inherit ? 'w-44' : 'w-32'} aria-label="Duration" {...frame}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {inherit && <SelectItem value={EFFECT_DURATION}>{inherit}</SelectItem>}
          <SelectItem value="instant">Instant</SelectItem>
          {!plain && <SelectItem value="permanent">Permanent</SelectItem>}
          {TURN_TIME_UNITS.map((unit) => (
            <SelectItem key={unit} value={unit}>{UNIT_LABELS[unit][Number(draft.amount) === 1 ? 0 : 1]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hours !== null && (
        <WorldInput
          type="number" min={0} step="any" aria-label="Duration Amount" className="w-20"
          value={draft.amount} onChange={(e) => edit({ amount: e.target.value })}
        />
      )}
    </>
  );
}

/** Each entity's own stats under its name, every stat id once (Q108). */
export function useStatOwners() {
  const { stats, statGroups, entities } = useGameData();
  return useMemo(() => {
    const seen = new Set<string>();
    const owners = entities.flatMap((entity) => {
      const own = resolvedEntityStats({ stats, statGroups }, entity).filter((s) => !seen.has(s.id) && seen.add(s.id));
      return own.length ? [{ id: entity.id, name: entity.name, stats: own }] : [];
    });
    return { owners, known: new Map<string, Stat>(owners.flatMap((o) => o.stats.map((s) => [s.id, s]))) };
  }, [entities, stats, statGroups]);
}

/** A stat picker over each entity's own stats, grouped by entity. */
export function StatSelect({ statId, onChange, frame }: { statId: string; onChange: (statId: string) => void; frame: ReturnType<typeof fieldFrame> }) {
  const { placeholders } = useGameData();
  const label = (name: string) => labelPlaceholders(name, placeholders);
  const { owners, known } = useStatOwners();
  const stat = known.get(statId);
  return (
    <Select value={statId || undefined} onValueChange={onChange}>
      <SelectTrigger className="w-44" aria-label="Stat" {...frame}>
        <SelectValue placeholder="Select stat">{stat ? label(stat.name) : statId}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {owners.map((owner) => (
          <SelectGroup key={owner.id}>
            <SelectLabel>{label(owner.name)}</SelectLabel>
            {owner.stats.map((s) => <SelectItem key={s.id} value={s.id}>{label(s.name)}</SelectItem>)}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

/** The part of a stat a row moves. */
export function FacetSelect({ facet, onChange, frame }: { facet: ItemStatFacet; onChange: (facet: ItemStatFacet) => void; frame: ReturnType<typeof fieldFrame> }) {
  return (
    <Select value={facet} onValueChange={(v) => onChange(v as ItemStatFacet)}>
      <SelectTrigger className="w-28" aria-label="Facet" {...frame}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FACETS.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** A row's amount, kept to finite numbers. */
export function AmountInput({ amount, onChange, frame }: { amount: number; onChange: (amount: number) => void; frame: ReturnType<typeof fieldFrame> }) {
  return (
    <WorldInput
      type="number"
      aria-label="Amount"
      className="w-24"
      value={amount}
      onChange={(e) => {
        const next = Number(e.target.value);
        if (Number.isFinite(next)) onChange(next);
      }}
      {...frame}
    />
  );
}

/** An application's power: a number above 0, blank for 1. Other typed values stay in the field unsaved. */
export function PowerInput({ power, onChange, frame }: { power: number | undefined; onChange: (power: number | undefined) => void; frame: ReturnType<typeof fieldFrame> }) {
  const [draft, setDraft] = useState(() => ({ power, text: power === undefined ? '' : String(power) }));
  // A change from elsewhere (undo, another row) replaces the draft.
  if (draft.power !== power) setDraft({ power, text: power === undefined ? '' : String(power) });
  return (
    <WorldInput
      type="number" min={0} step="any" aria-label="Power" placeholder="1" className="w-20" value={draft.text}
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
  const source = useRuleSource();
  const label = (name: string) => (source ? labelPlaceholders(name, source.placeholders) : name);
  const owners = useMemo(
    () => itemTraitOptions((source?.gateInput.owners ?? []).filter((owner) => ownerId === undefined || owner.id === ownerId)), [source, ownerId],
  );
  const known = useMemo(() => new Map<string, Trait>(owners.flatMap((o) => o.traits.map((t) => [t.id, t]))), [owners]);
  const trait = known.get(traitId);
  return (
    <Select value={traitId || undefined} onValueChange={onChange}>
      <SelectTrigger className="w-44" aria-label="Trait" {...frame}>
        <SelectValue placeholder="Select trait">{trait ? label(trait.name) : traitId}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {owners.map((owner) => (
          <SelectGroup key={owner.id}>
            <SelectLabel>{label(owner.name)}</SelectLabel>
            {owner.traits.map((t) => <SelectItem key={t.id} value={t.id}>{label(t.name)}</SelectItem>)}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

const NONE_BODY = 'none:';

/** A Body picker: None, then the world's Bodies. */
export function BodySelect({ pick, onChange, frame, disabled }: {
  pick: BodyPick | undefined; onChange: (pick: BodyPick) => void; frame: ReturnType<typeof fieldFrame>; disabled?: boolean;
}) {
  const { bodies, placeholders } = useGameData();
  const value = pick ? (pick.kind === 'none' ? NONE_BODY : pick.id) : '';
  return (
    <Select value={value || undefined} onValueChange={(v) => onChange(v === NONE_BODY ? { kind: 'none' } : { kind: 'body', id: v })} disabled={disabled}>
      <SelectTrigger className="w-44" aria-label="Body" {...frame}>
        <SelectValue placeholder="Select Body" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE_BODY}>None</SelectItem>
        {bodies.map((body) => <SelectItem key={body.id} value={body.id}>{labelPlaceholders(body.name, placeholders)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
