import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useGameData } from '@/contexts/GameDataContext';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Hint } from '@/components/ui/typography';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { resolvedEntityStats } from '@/lib/statLinks';
import { randomUUID } from '@/lib/uuid';
import { itemTraitOptions } from '@/lib/items';
import { effectsInTabOrder } from '@/lib/effectGroupTree';
import { TURN_TIME_UNITS, joinTurnHours, splitTurnHours, type TurnTimeUnit } from '@/lib/gameClock';
import { useRuleSource } from '@/contexts/RuleSourceContext';
import type { Item, ItemEffectApply, ItemEffectDuration, ItemStatEffect, ItemStatFacet, ItemTiming, ItemTraitEffect, Stat, Trait } from '@/types';

const FACETS: { value: ItemStatFacet; label: string }[] = [
  { value: 'value', label: 'Value' },
  { value: 'min', label: 'Min' },
  { value: 'max', label: 'Max' },
  { value: 'regen', label: 'Regen' },
];

/** The timings this editor offers. */
const TIMINGS: { value: ItemTiming; label: string }[] = [
  { value: 'equipped', label: 'While Equipped' },
  { value: 'owned', label: 'While Owned' },
  { value: 'used', label: 'After Use' },
  { value: 'firstObtain', label: 'On First Obtain' },
];

const UNIT_LABELS: Record<TurnTimeUnit, [one: string, many: string]> = {
  minutes: ['Minute', 'Minutes'],
  hours: ['Hour', 'Hours'],
  days: ['Day', 'Days'],
  weeks: ['Week', 'Weeks'],
};

/** The pick that leaves an apply row on the Effect's own duration. */
const EFFECT_DURATION = 'effect';

/** A duration: Instant, Permanent, or an amount of story time (Q7). With `inherit`, also the Effect's own duration (`undefined`). */
export function DurationField({ value, onChange, frame, inherit }: {
  value: ItemEffectDuration | undefined; onChange: (duration: ItemEffectDuration | undefined) => void; frame: ReturnType<typeof fieldFrame>;
  inherit?: string;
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
  const picked = inherit && !value ? EFFECT_DURATION : hours === null ? value?.kind ?? 'permanent' : draft.unit;
  const pick = (v: string) => {
    if (v === EFFECT_DURATION) onChange(undefined);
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
          <SelectItem value="permanent">Permanent</SelectItem>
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

/** A trait picker over each owner's own traits, every id once, Automatic ones left out (Q117). */
export function TraitSelect({ traitId, onChange, frame }: { traitId: string; onChange: (traitId: string) => void; frame: ReturnType<typeof fieldFrame> }) {
  const source = useRuleSource();
  const label = (name: string) => (source ? labelPlaceholders(name, source.placeholders) : name);
  const owners = useMemo(() => itemTraitOptions(source?.gateInput.owners ?? []), [source]);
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

const TimingSelect = ({ timing, onChange, frame }: { timing: ItemTiming; onChange: (timing: ItemTiming) => void; frame: ReturnType<typeof fieldFrame> }) => (
  <Select value={timing} onValueChange={(v) => onChange(v as ItemTiming)}>
    <SelectTrigger className="w-40" aria-label="Timing" {...frame}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {TIMINGS.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
    </SelectContent>
  </Select>
);

/** The item's stat effect rows: a stat, a facet, a timing and an amount each (Q50, Q51). */
export const ItemEffectsFields = ({ item, apply }: { item: Item; apply: (patch: Partial<Item>) => void }) => {
  const rows = item.statEffects;
  const write = (next: ItemStatEffect[]) => apply({ statEffects: next });
  const update = (index: number, patch: Partial<ItemStatEffect>) => write(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const add = () => write([...rows, { id: randomUUID(), statId: '', facet: 'value', timing: 'equipped', amount: 0, op: 'add' }]);

  return (
    <div className="space-y-2">
      <Label>Stat Effects</Label>
      <Hint>Changes the stats of whoever owns it</Hint>
      {rows.map((row, index) => (
        <div key={row.id} className="flex flex-wrap items-center gap-2">
          <StatSelect statId={row.statId} onChange={(statId) => update(index, { statId })} frame={fieldFrame('statEffects', row.id, 'statId')} />
          <FacetSelect facet={row.facet} onChange={(facet) => update(index, { facet })} frame={fieldFrame('statEffects', row.id, 'facet')} />
          <TimingSelect timing={row.timing} onChange={(timing) => update(index, { timing })} frame={fieldFrame('statEffects', row.id, 'timing')} />
          <AmountInput amount={row.amount} onChange={(amount) => update(index, { amount })} frame={fieldFrame('statEffects', row.id, 'amount')} />
          <Button variant="ghost" size="icon" aria-label="Remove Stat Effect" onClick={() => write(rows.filter((_, i) => i !== index))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button size="sm" onClick={add}>Add Stat Effect</Button>
    </div>
  );
};

/** The item's trait effect rows: a trait and a timing each. */
export const ItemTraitEffectsFields = ({ item, apply }: { item: Item; apply: (patch: Partial<Item>) => void }) => {
  const rows = item.traitEffects;
  const write = (next: ItemTraitEffect[]) => apply({ traitEffects: next });
  const update = (index: number, patch: Partial<ItemTraitEffect>) => write(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const add = () => write([...rows, { id: randomUUID(), traitId: '', timing: 'equipped' }]);

  return (
    <div className="space-y-2">
      <Label>Trait Effects</Label>
      <Hint>Gives whoever owns it a trait from their own list</Hint>
      {rows.map((row, index) => (
        <div key={row.id} className="flex flex-wrap items-center gap-2">
          <TraitSelect traitId={row.traitId} onChange={(traitId) => update(index, { traitId })} frame={fieldFrame('traitEffects', row.id, 'traitId')} />
          <TimingSelect timing={row.timing} onChange={(timing) => update(index, { timing })} frame={fieldFrame('traitEffects', row.id, 'timing')} />
          <Button variant="ghost" size="icon" aria-label="Remove Trait Effect" onClick={() => write(rows.filter((_, i) => i !== index))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button size="sm" onClick={add}>Add Trait Effect</Button>
    </div>
  );
};

/** The item's After Use rows that apply an Effect: an Effect, a duration and a power each. */
export const ItemEffectAppliesField = ({ item, apply, onOpenEffects }: {
  item: Item;
  apply: (patch: Partial<Item>) => void;
  /** Opens the World Editor's Effects tab; absent, the hint names it without a link. */
  onOpenEffects?: () => void;
}) => {
  const { effects, effectGroups, placeholders } = useGameData();
  const listed = effectsInTabOrder(effectGroups, effects);
  const label = (name: string) => labelPlaceholders(name, placeholders);
  const rows = item.effectApplies ?? [];
  const write = (next: ItemEffectApply[]) => apply({ effectApplies: next });
  const update = (index: number, next: ItemEffectApply) => write(rows.map((row, i) => (i === index ? next : row)));
  const add = () => write([...rows, { id: randomUUID(), effectId: listed[0]?.id ?? '' }]);
  const named = new Map(effects.map((effect) => [effect.id, effect]));

  return (
    <div className="space-y-2">
      <Label>After Use Effects</Label>
      <Hint>
        Applies an Effect to whoever uses it. Add Effects on the{' '}
        {onOpenEffects
          ? <Button variant="link" className="h-auto p-0 text-helper font-semibold" onClick={onOpenEffects}>Effects</Button>
          : <b>Effects</b>}{' '}
        tab under <b>Combat</b>.
      </Hint>
      {rows.map((row, index) => (
        <div key={row.id} className="flex flex-wrap items-center gap-2">
          <Select value={row.effectId || undefined} onValueChange={(effectId) => update(index, { ...row, effectId })}>
            <SelectTrigger className="w-44" aria-label="Effect" {...fieldFrame('effectApplies', row.id, 'effectId')}>
              <SelectValue placeholder="Select Effect">{named.has(row.effectId) ? label(named.get(row.effectId)!.name) : row.effectId}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {listed.map((effect) => <SelectItem key={effect.id} value={effect.id}>{label(effect.name) || 'Effect'}</SelectItem>)}
            </SelectContent>
          </Select>
          <DurationField
            value={row.duration} inherit="Effect's Duration" frame={fieldFrame('effectApplies', row.id, 'duration')}
            onChange={(duration) => {
              const { duration: _was, ...rest } = row;
              update(index, duration ? { ...rest, duration } : rest);
            }}
          />
          <span className="text-helper text-muted-foreground">Power</span>
          <PowerInput
            power={row.power} frame={fieldFrame('effectApplies', row.id, 'power')}
            onChange={(power) => {
              const { power: _was, ...rest } = row;
              update(index, power === undefined ? rest : { ...rest, power });
            }}
          />
          <Button variant="ghost" size="icon" aria-label="Remove After Use Effect" onClick={() => write(rows.filter((_, i) => i !== index))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button size="sm" onClick={add} disabled={!effects.length}>Add After Use Effect</Button>
    </div>
  );
};
