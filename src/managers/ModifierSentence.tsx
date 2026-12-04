import type { ReactNode } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { QuietTrashButton } from '@/components/ui/quiet-trash-button';
import { SentenceToken } from '@/components/ui/sentence-token';
import { fieldFrame } from '@/lib/historyField';
import { regenUnitOf, rowAmountShown, rowPerText, rowShowing } from '@/lib/regenUnits';
import { durationText } from '@/lib/timedRowMigration';
import { randomUUID } from '@/lib/uuid';
import type { BodyPick, ItemEffectDuration, ItemStatFacet, ModifierRow, Stat, StatModifierRow } from '@/types';
import { AmountInput, BodySelect, DurationField, FacetSelect, PowerInput, RegenUnitSelect, StatSelect, TraitSelect, type FacetSet } from './ItemEffectsFields';
import { useModifierWorld } from './modifierWorld';

/** Each kind's name in its Add and Remove labels. */
export const MODIFIER_KIND_LABEL: Record<ModifierRow['kind'], string> = { stat: 'Stat', trait: 'Trait', effect: 'Effect', body: 'Body' };

/** Every row kind, in the order the Add menu offers them. */
export const MODIFIER_KINDS: readonly ModifierRow['kind'][] = ['stat', 'trait', 'effect', 'body'];

const FACET_WORD: Record<ItemStatFacet, string> = { value: '', min: ' Min', max: ' Max', regen: ' Regen' };

/** A new row of `kind`; an Apply Effect row starts on `effectId`. */
export const blankModifierRow = (kind: ModifierRow['kind'], effectId: string): ModifierRow => {
  const id = randomUUID();
  if (kind === 'stat') return { id, kind, statId: '', facet: 'value', amount: 0 };
  if (kind === 'trait') return { id, kind, traitId: '' };
  if (kind === 'body') return { id, kind };
  return { id, kind, effectId };
};

/** `row` with `duration` set, or without one when it is absent. */
export const withDuration = <R extends ModifierRow>(row: R, duration: ItemEffectDuration | undefined): R => {
  const { duration: _was, ...rest } = row as R & { duration?: ItemEffectDuration };
  return (duration ? { ...rest, duration } : rest) as R;
};

/** A host's own stat token, such as a trait's stat with its side. */
export interface StatTokenOverride<T> {
  text: (row: T & StatModifierRow) => string;
  /** The stat the row names, whose Regen unit a row takes when it turns to Regen. */
  stat?: (row: T & StatModifierRow) => Stat | undefined;
  editor: (row: T & StatModifierRow, onPick: (row: T & StatModifierRow) => void, frame: ReturnType<typeof fieldFrame>) => ReactNode;
}

/** A token wrapped in the history frame of the field it edits. */
const framed = (list: string, rowId: string, field: string, token: ReactNode) => <span {...fieldFrame(list, rowId, field)}>{token}</span>;

/** How long a once row lasts, as the words after its action. A plain row's Instant change stays for good; an Apply
 *  Effect row's absent duration is the Effect's own. */
const durationWords = (duration: ItemEffectDuration | undefined, effect: boolean) => {
  if (duration?.kind === 'time') return `for ${durationText(duration.hours)}`;
  if (!effect) return 'permanently';
  if (duration?.kind === 'permanent') return 'until removed';
  return duration ? 'for an instant' : "for the Effect's duration";
};

/**
 * One Modifier row as a sentence of tokens: "modify Vigor by +2", "give Brave", "apply Poison at full power",
 * "set the Body to Wolf". `lead` starts it and lowercases the verb; `once` adds how long it lasts.
 */
export function ModifierSentence<T extends ModifierRow>({
  row, onChange, onRemove, once, lead, statToken, traitOwnerId, list = 'modifiers', facets,
}: {
  row: T;
  onChange: (row: T) => void;
  onRemove: () => void;
  once: boolean;
  lead?: ReactNode;
  statToken?: StatTokenOverride<T>;
  /** Limits a trait row to that owner's tree. */
  traitOwnerId?: string;
  /** The record field the row's history frames sit under. */
  list?: string;
  /** The facets the stat token offers, in place of the item facets. */
  facets?: FacetSet;
}) {
  const world = useModifierWorld();
  const frame = (field: string) => fieldFrame(list, row.id, field);
  const verb = (word: string) => (lead ? word.toLowerCase() : word);
  const set = (patch: Partial<ModifierRow>) => onChange({ ...row, ...patch } as T);

  const ownStat = (id: string) => world.statOwners.flatMap((o) => o.stats).find((s) => s.id === id);
  const statName = (id: string) => {
    const stat = ownStat(id);
    return stat ? world.label(stat.name) : 'a stat';
  };
  const traitName = (id: string) => {
    const trait = world.traitOwners.flatMap((o) => o.traits).find((t) => t.id === id);
    return trait ? world.traitLabel(trait.name) : 'a trait';
  };
  const effectName = (id: string) => {
    const effect = world.effects.find((e) => e.id === id);
    return effect ? world.label(effect.name) : 'an Effect';
  };
  const bodyName = (pick: BodyPick | undefined) => {
    if (pick?.kind === 'none') return 'None';
    const body = pick && world.bodies.find((b) => b.id === pick.id);
    return body ? world.label(body.name) : 'a Body';
  };

  const duration = (effect: boolean) => {
    if (!once) return null;
    const words = durationWords(row.duration, effect);
    return (
      <>
        {' '}
        {framed(list, row.id, 'duration', (
          <SentenceToken fit label={`Duration: ${words}`} editor={(
            <div className="flex items-center gap-2">
              <DurationField
                plain={!effect} inherit={effect ? "Effect's Duration" : undefined} value={row.duration} frame={frame('duration')}
                onChange={(next) => onChange(withDuration(row, effect || next?.kind === 'time' ? next : undefined))}
              />
            </div>
          )}>{words}</SentenceToken>
        ))}
      </>
    );
  };

  let sentence: ReactNode;
  if (row.kind === 'stat') {
    const stat = row as T & StatModifierRow;
    const name = statToken ? statToken.text(stat) : statName(stat.statId);
    const shown = rowAmountShown(stat);
    const regen = stat.facet === 'regen';
    const unit = regenUnitOf(stat);
    const amount = `${shown >= 0 ? `+${shown}` : shown}${rowPerText(stat)}`;
    // A row that turns to Regen reads per its stat's unit; the number shown stays.
    const setFacet = (facet: ItemStatFacet) => {
      const named = statToken?.stat ? statToken.stat(stat) : ownStat(stat.statId);
      onChange(rowShowing(stat, shown, facet, facet === 'regen' && !regen && named ? regenUnitOf(named) : unit));
    };
    sentence = (
      <>
        {verb('Modify')}{' '}
        {framed(list, row.id, 'statId', framed(list, row.id, 'facet', (
          <SentenceToken fit label={`Stat: ${name}${FACET_WORD[stat.facet]}`} editor={(
            <div className="flex items-center gap-2">
              {statToken
                ? statToken.editor(stat, onChange, frame('statId'))
                : <StatSelect statId={stat.statId} frame={frame('statId')} onChange={(statId) => set({ statId })} />}
              <FacetSelect facet={stat.facet} facets={facets} frame={frame('facet')} onChange={setFacet} />
            </div>
          )}>{name}{FACET_WORD[stat.facet]}</SentenceToken>
        )))}
        {' by '}
        {framed(list, row.id, 'amount', (
          <SentenceToken fit label={`Amount: ${amount}`} editor={(
            <div className="flex items-center gap-2">
              <AmountInput amount={shown} frame={frame('amount')} onChange={(next) => onChange(rowShowing(stat, next))} />
              {regen && (
                <>
                  <span className="shrink-0 text-meta text-muted-foreground" aria-hidden="true">per</span>
                  <RegenUnitSelect unit={unit} frame={frame('regenUnit')} onChange={(next) => onChange(rowShowing(stat, shown, 'regen', next))} />
                </>
              )}
            </div>
          )}>{amount}</SentenceToken>
        ))}
        {duration(false)}
      </>
    );
  } else if (row.kind === 'trait') {
    const name = traitName(row.traitId);
    sentence = (
      <>
        {verb('Give')}{' '}
        {framed(list, row.id, 'traitId', (
          <SentenceToken fit label={`Trait: ${name}`} editor={(
            <TraitSelect traitId={row.traitId} frame={frame('traitId')} ownerId={traitOwnerId} onChange={(traitId) => set({ traitId })} />
          )}>{name}</SentenceToken>
        ))}
        {duration(false)}
      </>
    );
  } else if (row.kind === 'body') {
    const name = bodyName(row.pick);
    sentence = (
      <>
        {verb('Set')}{' the Body to '}
        {framed(list, row.id, 'pick', (
          <SentenceToken fit label={`Body: ${name}`} editor={<BodySelect pick={row.pick} frame={frame('pick')} onChange={(pick) => set({ pick })} />}>
            {name}
          </SentenceToken>
        ))}
        {duration(false)}
      </>
    );
  } else {
    const name = effectName(row.effectId);
    const power = row.power === undefined || row.power === 1 ? 'full power' : `power ${row.power}`;
    sentence = (
      <>
        {verb('Apply')}{' '}
        {framed(list, row.id, 'effectId', (
          <SentenceToken fit label={`Effect: ${name}`} editor={(
            <Select value={row.effectId || undefined} onValueChange={(effectId) => set({ effectId })}>
              <SelectTrigger className="w-56" aria-label="Effect" {...frame('effectId')}>
                <SelectValue placeholder="Select Effect">{world.effects.some((e) => e.id === row.effectId) ? name : row.effectId}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {world.effects.map((effect) => <SelectItem key={effect.id} value={effect.id}>{world.label(effect.name) || 'Effect'}</SelectItem>)}
              </SelectContent>
            </Select>
          )}>{name}</SentenceToken>
        ))}
        {' at '}
        {framed(list, row.id, 'power', (
          <SentenceToken fit label={`Power: ${power}`} editor={(
            <PowerInput
              power={row.power} frame={frame('power')}
              onChange={(next) => {
                const { power: _was, ...rest } = row;
                onChange((next === undefined ? rest : { ...rest, power: next }) as T);
              }}
            />
          )}>{power}</SentenceToken>
        ))}
        {duration(true)}
      </>
    );
  }

  return (
    <div className="flex items-start justify-between gap-2">
      <p className="min-w-0 text-label leading-8">{lead}{sentence}.</p>
      <QuietTrashButton label={`Remove ${MODIFIER_KIND_LABEL[row.kind]}`} onClick={onRemove} />
    </div>
  );
}
