import type { ReactElement, ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { QuietTrashButton } from '@/components/ui/quiet-trash-button';
import { SentenceToken } from '@/components/ui/sentence-token';
import { fieldFrame, fieldHolds } from '@/lib/historyField';
import { regenUnitOf, rowAmountShown, rowShowing } from '@/lib/regenUnits';
import { durationLabel } from '@/lib/timedRowMigration';
import { randomUUID } from '@/lib/uuid';
import type { BodyPick, ItemEffectDuration, ItemStatFacet, ModifierRow, RegenUnit, Stat, StatModifierRow } from '@/types';
import { AmountInput, BodySelect, DurationField, FacetSelect, PowerInput, RegenUnitSelect, StatSelect, TraitSelect, type FacetSet } from './ItemEffectsFields';
import { useModifierWorld } from './modifierWorld';

/** Each kind's name in its Add and Remove labels. */
export const MODIFIER_KIND_LABEL: Record<ModifierRow['kind'], string> = {
  get stat() { return i18n.t(($) => $.editor.modifierSentence.kindLabel.stat); },
  get trait() { return i18n.t(($) => $.editor.modifierSentence.kindLabel.trait); },
  get effect() { return i18n.t(($) => $.editor.modifierSentence.kindLabel.effect); },
  get body() { return i18n.t(($) => $.editor.modifierSentence.kindLabel.body); },
  get skill() { return i18n.t(($) => $.editor.modifierSentence.kindLabel.skill); },
};

/** Every row kind, in the order the Add menu offers them. */
// eslint-disable-next-line no-restricted-syntax -- row kind ids, typed by ModifierRow['kind']; the all-caps name is read by other files
export const MODIFIER_KINDS: readonly ModifierRow['kind'][] = ['stat', 'trait', 'effect', 'body', 'skill'];

/** A stat's name with its facet's word. */
function facetName(facet: ItemStatFacet, name: string): string {
  switch (facet) {
    case 'value': return name;
    case 'min': return i18n.t(($) => $.editor.modifierSentence.statFacet.min, { name });
    case 'max': return i18n.t(($) => $.editor.modifierSentence.statFacet.max, { name });
    case 'regen': return i18n.t(($) => $.editor.modifierSentence.statFacet.regen, { name });
  }
}

/** A row's shown amount, signed, and per its Regen unit when it has one. */
function amountText(amount: number, per: RegenUnit | null): string {
  const gain = amount >= 0;
  switch (per) {
    case null: return gain
      ? i18n.t(($) => $.editor.modifierSentence.amount.gain, { amount })
      : i18n.t(($) => $.editor.modifierSentence.amount.change, { amount });
    case 'minutes': return gain
      ? i18n.t(($) => $.editor.modifierSentence.amountPer.minutes.gain, { amount })
      : i18n.t(($) => $.editor.modifierSentence.amountPer.minutes.change, { amount });
    case 'hours': return gain
      ? i18n.t(($) => $.editor.modifierSentence.amountPer.hours.gain, { amount })
      : i18n.t(($) => $.editor.modifierSentence.amountPer.hours.change, { amount });
    case 'days': return gain
      ? i18n.t(($) => $.editor.modifierSentence.amountPer.days.gain, { amount })
      : i18n.t(($) => $.editor.modifierSentence.amountPer.days.change, { amount });
    case 'weeks': return gain
      ? i18n.t(($) => $.editor.modifierSentence.amountPer.weeks.gain, { amount })
      : i18n.t(($) => $.editor.modifierSentence.amountPer.weeks.change, { amount });
  }
}

/** The Remove button's name for a row of `kind`. */
function removeLabel(kind: ModifierRow['kind']): string {
  switch (kind) {
    case 'stat': return i18n.t(($) => $.editor.modifierSentence.remove.stat);
    case 'trait': return i18n.t(($) => $.editor.modifierSentence.remove.trait);
    case 'effect': return i18n.t(($) => $.editor.modifierSentence.remove.effect);
    case 'body': return i18n.t(($) => $.editor.modifierSentence.remove.body);
    case 'skill': return i18n.t(($) => $.editor.modifierSentence.remove.skill);
  }
}

/** A new row of `kind`; an Apply Effect row starts on `effectId`. */
export const blankModifierRow = (kind: ModifierRow['kind'], effectId: string): ModifierRow => {
  const id = randomUUID();
  if (kind === 'stat') return { id, kind, statId: '', facet: 'value', amount: 0 };
  if (kind === 'trait') return { id, kind, traitId: '' };
  if (kind === 'body') return { id, kind };
  if (kind === 'skill') return { id, kind, skillId: '' };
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

/** A Skill row's own amount or power editor, and what it does to the sentence. */
export interface StrengthToken {
  editor: ReactNode;
  /** What the token shows for a scaled amount or power: its text, and the same with a broken part marked. */
  equation?: { text: string; shown: ReactNode; broken?: string };
  /** The result is worked out for each of several targets, so the sentence ends by saying what lands. */
  perTarget?: boolean;
}

/** The row fields a token edits, by their history-frame names. */
type RowField = 'duration' | 'statId' | 'facet' | 'amount' | 'regenUnit' | 'traitId' | 'pick' | 'effectId' | 'power' | 'skillId';

/** A token in the history frame of its field. A `scaled` one also stands in for the row's closed scale fields. */
const framed = (list: string, rowId: string, field: RowField, token: ReactNode, scaled = false) => (
  <span {...fieldFrame(list, rowId, field)} {...(scaled && fieldHolds(list, rowId, 'scale'))}>{token}</span>
);

/** How long a once row lasts, as the words after its action. A plain row's Instant change stays for good; an Apply
 *  Effect row's absent duration is the Effect's own. */
const durationWords = (duration: ItemEffectDuration | undefined, effect: boolean) => {
  if (duration?.kind === 'time') return i18n.t(($) => $.editor.modifierSentence.forDuration, { duration: durationLabel(duration.hours) });
  if (!effect) return i18n.t(($) => $.editor.modifierSentence.permanently);
  if (duration?.kind === 'permanent') return i18n.t(($) => $.editor.modifierSentence.untilRemoved);
  return duration ? i18n.t(($) => $.editor.modifierSentence.forAnInstant) : i18n.t(($) => $.editor.modifierSentence.forEffectDuration);
};

/** The tokens a sentence places by tag. */
type SentenceParts = Record<string, ReactElement>;

/** One row's sentence in its kind's shape: led by the caller's `lead` or not, with a duration token or not. */
function RowSentence({ kind, led, lasting, perTarget, parts }: {
  kind: ModifierRow['kind']; led: boolean; lasting: boolean; perTarget?: boolean; parts: SentenceParts;
}) {
  const { t } = useTranslation('editor');
  switch (kind) {
    case 'stat':
      if (perTarget) return <Trans t={t} i18nKey={($) => $.editor.modifierSentence.stat.ledEachTarget} components={parts} />;
      if (led) {
        return lasting
          ? <Trans t={t} i18nKey={($) => $.editor.modifierSentence.stat.ledLasting} components={parts} />
          : <Trans t={t} i18nKey={($) => $.editor.modifierSentence.stat.led} components={parts} />;
      }
      return lasting
        ? <Trans t={t} i18nKey={($) => $.editor.modifierSentence.stat.lasting} components={parts} />
        : <Trans t={t} i18nKey={($) => $.editor.modifierSentence.stat.plain} components={parts} />;
    case 'trait':
      if (led) {
        return lasting
          ? <Trans t={t} i18nKey={($) => $.editor.modifierSentence.trait.ledLasting} components={parts} />
          : <Trans t={t} i18nKey={($) => $.editor.modifierSentence.trait.led} components={parts} />;
      }
      return lasting
        ? <Trans t={t} i18nKey={($) => $.editor.modifierSentence.trait.lasting} components={parts} />
        : <Trans t={t} i18nKey={($) => $.editor.modifierSentence.trait.plain} components={parts} />;
    case 'body':
      if (led) {
        return lasting
          ? <Trans t={t} i18nKey={($) => $.editor.modifierSentence.body.ledLasting} components={parts} />
          : <Trans t={t} i18nKey={($) => $.editor.modifierSentence.body.led} components={parts} />;
      }
      return lasting
        ? <Trans t={t} i18nKey={($) => $.editor.modifierSentence.body.lasting} components={parts} />
        : <Trans t={t} i18nKey={($) => $.editor.modifierSentence.body.plain} components={parts} />;
    case 'effect':
      if (perTarget) return <Trans t={t} i18nKey={($) => $.editor.modifierSentence.effect.ledStrongest} components={parts} />;
      if (led) {
        return lasting
          ? <Trans t={t} i18nKey={($) => $.editor.modifierSentence.effect.ledLasting} components={parts} />
          : <Trans t={t} i18nKey={($) => $.editor.modifierSentence.effect.led} components={parts} />;
      }
      return lasting
        ? <Trans t={t} i18nKey={($) => $.editor.modifierSentence.effect.lasting} components={parts} />
        : <Trans t={t} i18nKey={($) => $.editor.modifierSentence.effect.plain} components={parts} />;
    // A grant lasts as long as its source, so it never takes a duration.
    case 'skill':
      return led
        ? <Trans t={t} i18nKey={($) => $.editor.modifierSentence.skill.led} components={parts} />
        : <Trans t={t} i18nKey={($) => $.editor.modifierSentence.skill.plain} components={parts} />;
  }
}

/**
 * One Modifier row as a sentence of tokens: "modify Vigor by +2", "give Brave", "apply Poison at full power",
 * "set the Body to Wolf", "give Fireball". `lead` starts it and lowercases the verb; `once` adds how long it lasts.
 */
export function ModifierSentence<T extends ModifierRow>({
  // eslint-disable-next-line no-restricted-syntax -- a record field name for history frames, not text
  row, onChange, onRemove, once, lead, statToken, traitOwnerId, list = 'modifiers', facets, strength,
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
  /** A Skill row's amount or power, which can grow with stats. `perTarget` needs a `lead`. */
  strength?: StrengthToken;
}) {
  const { t } = useTranslation('editor');
  const world = useModifierWorld();
  const frame = (field: RowField) => fieldFrame(list, row.id, field);
  const set = (patch: Partial<ModifierRow>) => onChange({ ...row, ...patch } as T);

  const ownStat = (id: string) => world.statOwners.flatMap((o) => o.stats).find((s) => s.id === id);
  const statName = (id: string) => {
    const stat = ownStat(id);
    return stat ? world.label(stat.name) : t(($) => $.editor.modifierSentence.aStat);
  };
  const traitName = (id: string) => {
    const trait = world.traitOwners.flatMap((o) => o.traits).find((tr) => tr.id === id);
    return trait ? world.traitLabel(trait.name) : t(($) => $.editor.modifierSentence.aTrait);
  };
  const effectName = (id: string) => {
    const effect = world.effects.find((e) => e.id === id);
    return effect ? world.label(effect.name) : t(($) => $.editor.modifierSentence.anEffect);
  };
  const bodyName = (pick: BodyPick | undefined) => {
    if (pick?.kind === 'none') return t(($) => $.editor.modifierSentence.noBody);
    const body = pick && world.bodies.find((b) => b.id === pick.id);
    return body ? world.label(body.name) : t(($) => $.editor.modifierSentence.aBody);
  };

  const skillName = (id: string) => {
    if (!id) return t(($) => $.editor.modifierSentence.aSkill);
    const skill = world.skills.find((s) => s.id === id);
    if (!skill) return t(($) => $.editor.entitySkillsField.unknownSkill);
    return world.label(skill.name) || t(($) => $.editor.skillManager.unnamedSkill);
  };

  const duration = (effect: boolean): SentenceParts => {
    if (!once || row.kind === 'skill') return {};
    const words = durationWords(row.duration, effect);
    return {
      duration: framed(list, row.id, 'duration', (
        <SentenceToken fit label={t(($) => $.editor.modifierSentence.label.duration, { text: words })} editor={(
          <div className="flex items-center gap-2">
            <DurationField
              choices={effect ? undefined : 'plain'} inherit={effect ? t(($) => $.editor.modifierSentence.effectDuration) : undefined} value={row.duration} frame={frame('duration')}
              onChange={(next) => onChange(withDuration(row, effect || next?.kind === 'time' ? next : undefined))}
            />
          </div>
        )}>{words}</SentenceToken>
      )),
    };
  };
  const scaled = strength?.equation && { flow: true, brokenPart: strength.equation.broken };
  const ledBy: SentenceParts = lead ? { lead: <>{lead}</> } : {};

  let parts: SentenceParts;
  if (row.kind === 'stat') {
    const stat = row as T & StatModifierRow;
    const name = statToken ? statToken.text(stat) : statName(stat.statId);
    const shown = rowAmountShown(stat);
    const regen = stat.facet === 'regen';
    const unit = regenUnitOf(stat);
    const amount = strength?.equation?.text ?? amountText(shown, regen ? unit : null);
    const statText = facetName(stat.facet, name);
    // A row that turns to Regen reads per its stat's unit; the number shown stays.
    const setFacet = (facet: ItemStatFacet) => {
      const named = statToken?.stat ? statToken.stat(stat) : ownStat(stat.statId);
      onChange(rowShowing(stat, shown, facet, facet === 'regen' && !regen && named ? regenUnitOf(named) : unit));
    };
    parts = {
      ...ledBy,
      stat: framed(list, row.id, 'statId', framed(list, row.id, 'facet', (
        <SentenceToken fit label={t(($) => $.editor.modifierSentence.label.stat, { name: statText })} editor={(
          <div className="flex items-center gap-2">
            {statToken
              ? statToken.editor(stat, onChange, frame('statId'))
              : <StatSelect statId={stat.statId} frame={frame('statId')} onChange={(statId) => set({ statId })} />}
            <FacetSelect facet={stat.facet} facets={facets} frame={frame('facet')} onChange={setFacet} />
          </div>
        )}>{statText}</SentenceToken>
      ))),
      amount: framed(list, row.id, 'amount', (
        <SentenceToken fit {...scaled} label={t(($) => $.editor.modifierSentence.label.amount, { amount })} editor={strength?.editor ?? (
          <div className="flex items-center gap-2">
            <AmountInput amount={shown} frame={frame('amount')} onChange={(next) => onChange(rowShowing(stat, next))} />
            {regen && (
              <>
                <span className="shrink-0 text-meta text-muted-foreground" aria-hidden="true">{t(($) => $.editor.modifierSentence.per)}</span>
                <RegenUnitSelect unit={unit} frame={frame('regenUnit')} onChange={(next) => onChange(rowShowing(stat, shown, 'regen', next))} />
              </>
            )}
          </div>
        )}>{strength?.equation?.shown ?? amount}</SentenceToken>
      ), !!strength),
      ...duration(false),
    };
  } else if (row.kind === 'trait') {
    const name = traitName(row.traitId);
    parts = {
      ...ledBy,
      trait: framed(list, row.id, 'traitId', (
        <SentenceToken fit label={t(($) => $.editor.modifierSentence.label.trait, { name })} editor={(
          <TraitSelect traitId={row.traitId} frame={frame('traitId')} ownerId={traitOwnerId} onChange={(traitId) => set({ traitId })} />
        )}>{name}</SentenceToken>
      )),
      ...duration(false),
    };
  } else if (row.kind === 'body') {
    const name = bodyName(row.pick);
    parts = {
      ...ledBy,
      body: framed(list, row.id, 'pick', (
        <SentenceToken fit label={t(($) => $.editor.modifierSentence.label.body, { name })} editor={<BodySelect pick={row.pick} frame={frame('pick')} onChange={(pick) => set({ pick })} />}>
          {name}
        </SentenceToken>
      )),
      ...duration(false),
    };
  } else if (row.kind === 'skill') {
    const name = skillName(row.skillId);
    parts = {
      ...ledBy,
      skill: framed(list, row.id, 'skillId', (
        <SentenceToken fit label={t(($) => $.editor.modifierSentence.label.skill, { name })} editor={(
          <Select value={row.skillId || undefined} onValueChange={(skillId) => set({ skillId })}>
            <SelectTrigger className="w-56" aria-label={t(($) => $.editor.modifierSentence.skillSelect)} {...frame('skillId')}>
              <SelectValue placeholder={t(($) => $.editor.modifierSentence.selectSkill)}>{name}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {world.skills.map((skill) => <SelectItem key={skill.id} value={skill.id}>{skillName(skill.id)}</SelectItem>)}
            </SelectContent>
          </Select>
        )}>{name}</SentenceToken>
      )),
    };
  } else {
    const name = effectName(row.effectId);
    const power = strength?.equation?.text ?? (row.power === undefined || row.power === 1
      ? t(($) => $.editor.modifierSentence.fullPower)
      : t(($) => $.editor.modifierSentence.power, { power: row.power }));
    parts = {
      ...ledBy,
      effect: framed(list, row.id, 'effectId', (
        <SentenceToken fit label={t(($) => $.editor.modifierSentence.label.effect, { name })} editor={(
          <Select value={row.effectId || undefined} onValueChange={(effectId) => set({ effectId })}>
            <SelectTrigger className="w-56" aria-label={t(($) => $.editor.modifierSentence.effectSelect)} {...frame('effectId')}>
              <SelectValue placeholder={t(($) => $.editor.modifierSentence.selectEffect)}>
                {world.effects.some((e) => e.id === row.effectId) ? name : row.effectId}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {world.effects.map((effect) => (
                <SelectItem key={effect.id} value={effect.id}>{world.label(effect.name) || t(($) => $.editor.modifierSentence.unnamedEffect)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}>{name}</SentenceToken>
      )),
      power: framed(list, row.id, 'power', (
        <SentenceToken fit {...scaled} label={t(($) => $.editor.modifierSentence.label.power, { power })} editor={strength?.editor ?? (
          <PowerInput
            power={row.power} frame={frame('power')}
            onChange={(next) => {
              const { power: _was, ...rest } = row;
              onChange((next === undefined ? rest : { ...rest, power: next }) as T);
            }}
          />
        )}>{strength?.equation?.shown ?? power}</SentenceToken>
      ), !!strength),
      ...duration(true),
    };
  }

  return (
    <div className="flex items-start justify-between gap-2">
      <p className="min-w-0 text-label leading-8"><RowSentence kind={row.kind} led={!!lead} lasting={once} perTarget={strength?.perTarget} parts={parts} /></p>
      <QuietTrashButton label={removeLabel(row.kind)} onClick={onRemove} />
    </div>
  );
}
