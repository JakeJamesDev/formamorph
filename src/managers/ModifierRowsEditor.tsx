import type { ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { useGameData } from '@/contexts/GameDataContext';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { randomUUID } from '@/lib/uuid';
import { effectsInTabOrder } from '@/lib/effectGroupTree';
import type { BodyModifierRow, EffectModifierRow, ModifierRow, StatModifierRow, TraitModifierRow } from '@/types';
import { AmountInput, BodySelect, DurationField, FacetSelect, PowerInput, StatSelect, TraitSelect } from './ItemEffectsFields';

/** The field list a row's history frames sit under. */
const FIELD = 'modifiers';

const REMOVE_LABEL = { stat: 'Remove Stat', trait: 'Remove Trait', effect: 'Remove Effect', body: 'Remove Body' } as const;

const ALL_KINDS: readonly ModifierRow['kind'][] = ['stat', 'trait', 'effect', 'body'];

/** A new row of `kind`, before its source adds its own fields. */
const blankRow = (kind: ModifierRow['kind'], effectId: string): ModifierRow => {
  const id = randomUUID();
  if (kind === 'stat') return { id, kind, statId: '', facet: 'value', amount: 0 };
  if (kind === 'trait') return { id, kind, traitId: '' };
  if (kind === 'body') return { id, kind };
  return { id, kind, effectId };
};

/** One list of Modifier rows: stat changes, traits, Apply Effects and one Body, each with its fields. `once` shows the duration
 *  of rows that act once; `adopt` gives a new row its source's own fields; `kinds` are the rows the list offers.
 *  `statPicker` replaces a stat row's stat Select; `traitOwnerId` limits trait rows to that owner's tree. Items and traits share it. */
export function ModifierRowsEditor<T extends ModifierRow>({ rows, onChange, once, adopt, kinds = ALL_KINDS, statPicker, traitOwnerId }: {
  rows: readonly T[];
  onChange: (rows: T[]) => void;
  once: boolean;
  adopt: (row: ModifierRow) => T;
  kinds?: readonly ModifierRow['kind'][];
  statPicker?: (row: T & StatModifierRow, onPick: (row: T & StatModifierRow) => void, frame: ReturnType<typeof fieldFrame>) => ReactNode;
  traitOwnerId?: string;
}) {
  const { effects, effectGroups, placeholders, bodies } = useGameData();
  const listed = effectsInTabOrder(effectGroups, effects);
  const named = new Map(effects.map((effect) => [effect.id, effect]));
  const label = (name: string) => labelPlaceholders(name, placeholders);
  const update = (index: number, next: T) => onChange(rows.map((row, i) => (i === index ? next : row)));
  const remove = (index: number) => onChange(rows.filter((_, i) => i !== index));
  const add = (kind: ModifierRow['kind']) => onChange([...rows, adopt(blankRow(kind, listed[0]?.id ?? ''))]);
  /** `row` with `duration` set, or without one when it is absent. */
  const withDuration = <R extends T>(row: R, duration: R['duration']): R => {
    const { duration: _was, ...rest } = row;
    return (duration ? { ...rest, duration } : rest) as R;
  };

  /** A plain row's duration, Instant or story time, where the row acts once. */
  const plainDuration = (row: T & (StatModifierRow | TraitModifierRow | BodyModifierRow), index: number) => once && (
    <DurationField
      plain value={row.duration} frame={fieldFrame(FIELD, row.id, 'duration')}
      onChange={(duration) => update(index, withDuration(row, duration?.kind === 'time' ? duration : undefined))}
    />
  );
  const statRow = (row: T & StatModifierRow, index: number) => (
    <>
      {statPicker
        ? statPicker(row, (next) => update(index, next), fieldFrame(FIELD, row.id, 'statId'))
        : <StatSelect statId={row.statId} onChange={(statId) => update(index, { ...row, statId })} frame={fieldFrame(FIELD, row.id, 'statId')} />}
      <FacetSelect facet={row.facet} onChange={(facet) => update(index, { ...row, facet })} frame={fieldFrame(FIELD, row.id, 'facet')} />
      <AmountInput amount={row.amount} onChange={(amount) => update(index, { ...row, amount })} frame={fieldFrame(FIELD, row.id, 'amount')} />
      {plainDuration(row, index)}
    </>
  );
  const traitRow = (row: T & TraitModifierRow, index: number) => (
    <>
      <TraitSelect
        traitId={row.traitId} onChange={(traitId) => update(index, { ...row, traitId })} frame={fieldFrame(FIELD, row.id, 'traitId')} ownerId={traitOwnerId}
      />
      {plainDuration(row, index)}
    </>
  );
  const bodyRow = (row: T & BodyModifierRow, index: number) => (
    <>
      <BodySelect pick={row.pick} onChange={(pick) => update(index, { ...row, pick })} frame={fieldFrame(FIELD, row.id, 'pick')} />
      {plainDuration(row, index)}
    </>
  );
  const effectRow = (row: T & EffectModifierRow, index: number) => (
    <>
      <Select value={row.effectId || undefined} onValueChange={(effectId) => update(index, { ...row, effectId })}>
        <SelectTrigger className="w-44" aria-label="Effect" {...fieldFrame(FIELD, row.id, 'effectId')}>
          <SelectValue placeholder="Select Effect">{named.has(row.effectId) ? label(named.get(row.effectId)!.name) : row.effectId}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {listed.map((effect) => <SelectItem key={effect.id} value={effect.id}>{label(effect.name) || 'Effect'}</SelectItem>)}
        </SelectContent>
      </Select>
      {once && (
        <DurationField
          value={row.duration} inherit="Effect's Duration" frame={fieldFrame(FIELD, row.id, 'duration')}
          onChange={(duration) => update(index, withDuration(row, duration))}
        />
      )}
      <span className="text-helper text-muted-foreground">Power</span>
      <PowerInput
        power={row.power} frame={fieldFrame(FIELD, row.id, 'power')}
        onChange={(power) => {
          const { power: _was, ...rest } = row;
          update(index, (power === undefined ? rest : { ...rest, power }) as T);
        }}
      />
    </>
  );
  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div key={row.id} className="flex flex-wrap items-center gap-2">
          {row.kind === 'stat' && statRow(row as T & StatModifierRow, index)}
          {row.kind === 'trait' && traitRow(row as T & TraitModifierRow, index)}
          {row.kind === 'effect' && effectRow(row as T & EffectModifierRow, index)}
          {row.kind === 'body' && bodyRow(row as T & BodyModifierRow, index)}
          <Button variant="ghost" size="icon" aria-label={REMOVE_LABEL[row.kind]} onClick={() => remove(index)}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {kinds.includes('stat') && <Button size="sm" onClick={() => add('stat')}>Add Stat</Button>}
        {kinds.includes('trait') && <Button size="sm" onClick={() => add('trait')}>Add Trait</Button>}
        {kinds.includes('effect') && <Button size="sm" onClick={() => add('effect')} disabled={!effects.length}>Add Effect</Button>}
        {kinds.includes('body') && bodies.length > 0 && !rows.some((row) => row.kind === 'body') && <Button size="sm" onClick={() => add('body')}>Add Body</Button>}
      </div>
    </div>
  );
}
