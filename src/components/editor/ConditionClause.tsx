import { Fragment, type ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Button } from '@/components/ui/button';
import { SentenceFlipToken, SentenceListToken, SentenceToken } from '@/components/ui/sentence-token';
import type { BreadcrumbPickerRow } from '@/components/ui/breadcrumb-picker';
import { Meta } from '@/components/ui/typography';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { ComparisonToken, NumberValueToken } from '@/components/editor/NumberConditionTokens';
import { readsWithNoOwner, targetKey, type ConditionTargets } from '@/lib/conditionTargets';
import { TimeConditionControls } from '@/components/editor/TimeConditionControls';
import { WeatherConditionControls } from '@/components/editor/WeatherConditionControls';
import { OpeningConditionControls } from '@/components/editor/OpeningConditionControls';
import { ItemConditionControls } from '@/components/editor/ItemConditionControls';
import { labelPlaceholders } from '@/lib/placementLetters';
import {
  flipped, conditionOwnerKey, conditionOwnerOf, withConditionOwner,
  type ClauseHost, type ClausePart, type ClauseView, type ConditionOption, type ConditionOptions,
} from '@/lib/traitGates';
import { Tip } from '@/components/ui/tooltip';
import type { OptionCondition, Placeholder, ConditionOwner, StatCondition, Condition } from '@/types';

/** What every clause of one field reads: the host's targets and names, and where a target opens. */
export interface ClauseContext {
  /** The traits, groups and stats by page, and each target's owner choices. */
  targets: ConditionTargets;
  options: ConditionOptions;
  placeholders: readonly Placeholder[];
  offWorld: boolean;
  clausesOf: (condition: Condition, view?: ClauseView) => ClausePart[];
  host: ClauseHost;
  onOpen: (condition: Condition) => void;
  opens: (condition: Condition) => boolean;
}

/** An edit to one Condition in place. `accepts` refuses one that would repeat a Condition (the duplicate guard). */
export interface ConditionEdit {
  replace: (next: Condition) => void;
  accepts: (next: Condition) => boolean;
}

type ItemCondition = Extract<Condition, { kind: 'item' }>;
type Tokened = Extract<Condition, { kind: 'trait' | 'group' | 'playingAs' | 'item' | 'stat' }>;

type SetCondition = Extract<Condition, { kind: 'time' | 'weather' | 'opening' }>;
const isSet = (condition: Condition): condition is SetCondition => condition.kind === 'time' || condition.kind === 'weather' || condition.kind === 'opening';

/** The set token's spoken label: its kind's name, then the set's text. */
function setLabel(kind: SetCondition['kind'], text: string): string {
  switch (kind) {
    case 'time': return i18n.t(($) => $.editor.requirementClause.setLabel.time, { text });
    case 'weather': return i18n.t(($) => $.editor.requirementClause.setLabel.weather, { text });
    case 'opening': return i18n.t(($) => $.editor.requirementClause.setLabel.opening, { text });
  }
}

/** The four forms of an item verb (Q21), in the order its list shows them. */
const itemForms: readonly { status: 'owned' | 'equipped'; not: boolean }[] = [
  { status: 'owned', not: false }, { status: 'owned', not: true }, { status: 'equipped', not: false }, { status: 'equipped', not: true },
];

/** `condition` read in one of the item verb's four forms. */
const inForm = (condition: ItemCondition, form: { status: 'owned' | 'equipped'; not: boolean }): ItemCondition => {
  const { not: _not, ...plain } = condition;
  return form.not ? { ...plain, status: form.status, not: true } : { ...plain, status: form.status };
};

/** "This … needs an owner." for a target of `kind`. */
function needsOwnerReason(kind: Condition['kind']): string {
  switch (kind) {
    case 'trait': return i18n.t(($) => $.editor.requirementClause.needsOwner.trait);
    case 'group': return i18n.t(($) => $.editor.requirementClause.needsOwner.group);
    case 'playingAs': return i18n.t(($) => $.editor.requirementClause.needsOwner.playingAs);
    case 'stat': return i18n.t(($) => $.editor.requirementClause.needsOwner.stat);
    case 'item': return i18n.t(($) => $.editor.requirementClause.needsOwner.item);
    case 'time': return i18n.t(($) => $.editor.requirementClause.needsOwner.time);
    case 'weather': return i18n.t(($) => $.editor.requirementClause.needsOwner.weather);
    case 'opening': return i18n.t(($) => $.editor.requirementClause.needsOwner.opening);
    case 'option': return i18n.t(($) => $.editor.requirementClause.needsOwner.option);
  }
}

/** "This … no longer exists." for a target of `kind`. */
function goneReason(kind: Condition['kind']): string {
  switch (kind) {
    case 'trait': return i18n.t(($) => $.editor.requirementClause.gone.trait);
    case 'group': return i18n.t(($) => $.editor.requirementClause.gone.group);
    case 'playingAs': return i18n.t(($) => $.editor.requirementClause.gone.playingAs);
    case 'stat': return i18n.t(($) => $.editor.requirementClause.gone.stat);
    case 'item': return i18n.t(($) => $.editor.requirementClause.gone.item);
    case 'time': return i18n.t(($) => $.editor.requirementClause.gone.time);
    case 'weather': return i18n.t(($) => $.editor.requirementClause.gone.weather);
    case 'opening': return i18n.t(($) => $.editor.requirementClause.gone.opening);
    case 'option': return i18n.t(($) => $.editor.requirementClause.gone.option);
  }
}

type OptionValueType = 'choice' | 'boolean' | 'number';

function optionValueReason(type: OptionValueType): string {
  switch (type) {
    case 'choice': return i18n.t(($) => $.editor.requirementClause.optionValue.choice);
    case 'boolean': return i18n.t(($) => $.editor.requirementClause.optionValue.boolean);
    case 'number': return i18n.t(($) => $.editor.requirementClause.optionValue.number);
  }
}

/** Why `part` of `condition` is broken, as its tooltip says it. `optionType` is a World Option's type now. */
function brokenReason(condition: Condition, part: ClausePart, optionType?: OptionValueType): string {
  if (part.why === 'owner') return needsOwnerReason(condition.kind);
  if (part.why === 'unlinked') return i18n.t(($) => $.editor.requirementClause.noEntityHasStat);
  if (part.role === 'subject') return i18n.t(($) => $.editor.requirementClause.ownerGone);
  if (part.role === 'value') return optionValueReason(optionType ?? 'choice');
  if (part.role === 'set') {
    if (condition.kind === 'time') return i18n.t(($) => $.editor.requirementClause.noTimePicked);
    if (condition.kind === 'weather') return i18n.t(($) => $.editor.requirementClause.noWeatherPicked);
    if (condition.kind === 'opening' && !condition.openings.length) return i18n.t(($) => $.editor.requirementClause.noOpeningPicked);
    return i18n.t(($) => $.editor.requirementClause.pickedOpeningGone);
  }
  return goneReason(condition.kind);
}

const withoutOwner = (condition: Condition): Condition => {
  if (!('owner' in condition)) return condition;
  const { owner: _owner, ...rest } = condition;
  // The rest of a union loses its discriminant link; `rest` keeps every field of `condition`'s own kind.
  return rest as Condition;
};

const idOf = (condition: Condition): string => ('id' in condition ? condition.id ?? '' : '');

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The text the verb flips to, for the verb token's spoken label. */
const flippedText = (parts: readonly ClausePart[], other: readonly ClausePart[]): string =>
  other.find((p, i) => p.text.toLowerCase() !== parts[i]?.text.toLowerCase())?.text ?? '';

/** The swap list's targets: those of the same kind (Q17), each once. */
const peersOf = (condition: Tokened, ctx: ClauseContext): readonly ConditionOption[] => {
  if (condition.kind === 'item') return (ctx.options.items ?? []).filter((o) => o.condition.kind === 'item' && o.condition.status === condition.status);
  if (condition.kind === 'playingAs') return ctx.options.personas;
  if (condition.kind !== 'stat') return ctx.targets.swapList.filter((o) => o.condition.kind === condition.kind);
  // A stat swap keeps its owner (Q34), so its peers are the stats of the pages that store that owner.
  const owner = conditionOwnerKey(conditionOwnerOf(condition));
  const seen = new Set<string>();
  return ctx.targets.pages.filter((p) => conditionOwnerKey(p.owner) === owner).flatMap((p) => p.options)
    .filter((o) => o.condition.kind === 'stat' && !seen.has(idOf(o.condition)) && seen.add(idOf(o.condition)));
};

/** A stat swap keeps the owner, operator and Not. A % value stays, since it reads the same on any stat; a Raw value
 *  is the new stat's own default (Q34). This is the one place that decides which fields a stat swap carries. */
export const statSwapped = (condition: StatCondition, option: ConditionOption): Condition => {
  const next = option.condition;
  if (next.kind !== 'stat') return next;
  const percent: Partial<Pick<StatCondition, 'unit' | 'value'>> = condition.unit === 'percent' ? { unit: condition.unit, value: condition.value } : {};
  return { ...next, ...percent, ...(condition.owner && { owner: condition.owner }), operator: condition.operator, ...(condition.not && { not: true as const }) };
};

/** One Condition as tokens: an owner list, a verb and a target swap list for a trait, a group, a persona or an item
 *  (an item verb lists four forms, and its checks open the State and identity controls); a flip and one set token for
 *  a time, weather or Opening; a stat or World Option has its own tokens. */
export function ConditionClause({ condition, edit, ctx, first }: {
  condition: Condition;
  edit: ConditionEdit;
  ctx: ClauseContext;
  /** The clause opens its Requirement's sentence. */
  first: boolean;
}) {
  const { t } = useTranslation('editor');
  const view: ClauseView = { host: ctx.host, sentenceStart: first };
  // A Condition with no owner on a target its host does not read alone needs an owner (Q45). Off-world none can be picked.
  const needsOwner = !ctx.offWorld && !conditionOwnerOf(condition) && !readsWithNoOwner(ctx.targets, condition);
  const parts = ctx.clausesOf(condition, view).map((p) => (needsOwner && p.role === 'target' && !p.broken ? { ...p, broken: true as const, why: 'owner' as const } : p));
  const text = (s: string) => <PlaceholderText text={s} placeholders={ctx.placeholders} />;
  const plain = (s: string) => labelPlaceholders(s, ctx.placeholders);
  if (isSet(condition)) return <SetClause condition={condition} parts={parts} edit={edit} ctx={ctx} view={view} />;
  if (condition.kind === 'option') return <OptionClause condition={condition} parts={parts} edit={edit} ctx={ctx} />;

  const peers = peersOf(condition, ctx);
  const choicesOf = (target: Condition) => ctx.targets.owners.get(targetKey(target)) ?? [];
  const targetName = (option: ConditionOption) =>
    ctx.clausesOf(option.condition, { host: ctx.host }).find((p) => p.role === 'target')?.text ?? option.label;

  // The owner choices: the target's, with the stored one first when the target no longer offers it.
  const subjectOf = (lead: boolean) => ctx.clausesOf(withoutOwner(condition), { host: ctx.host, sentenceStart: lead }).find((p) => p.role === 'subject')?.text;
  const plainSubject = subjectOf(false);
  const leadSubject = subjectOf(true);
  // A fixed subject has a lead form; a name has none, and code capitalizes it.
  const noOwnerSubject = leadSubject !== plainSubject ? leadSubject : plainSubject && capital(plainSubject);
  const ownerName = (o?: ConditionOwner) => {
    if (!o) return noOwnerSubject || t(($) => $.editor.requirementClause.noOwner);
    return o.kind === 'you' ? t(($) => $.editor.requirementClause.thePlayer) : o.name ?? '';
  };
  const currentOwner = conditionOwnerKey(conditionOwnerOf(condition));
  const choices = choicesOf(condition);
  const owners: { owner?: ConditionOwner; name: string }[] = (condition.kind === 'playingAs' ? []
    : choices.some((o) => conditionOwnerKey(o) === currentOwner) ? choices : [conditionOwnerOf(condition), ...choices])
    .map((owner) => ({ owner, name: ownerName(owner) }));
  const ownerRows: BreadcrumbPickerRow<string>[] = owners.map((o) => {
    const key = conditionOwnerKey(o.owner);
    return { key, value: key, name: o.name, disabled: key !== currentOwner && !edit.accepts(withConditionOwner(withoutOwner(condition), o.owner)) };
  });
  const pickOwner = (key: string) => {
    if (key === currentOwner) return;
    edit.replace(withConditionOwner(withoutOwner(condition), owners.find((o) => conditionOwnerKey(o.owner) === key)?.owner));
  };
  const picksOwner = !ctx.offWorld && owners.length > 1;

  // A swap keeps the owner when the new target allows it, else clears it.
  const swapped = (option: ConditionOption): Condition => {
    if (condition.kind === 'stat') return statSwapped(condition, option);
    const owner = conditionOwnerOf(condition);
    const keeps = owner && choicesOf(option.condition).some((o) => conditionOwnerKey(o) === conditionOwnerKey(owner));
    const next = condition.not ? { ...option.condition, not: true as const } : option.condition;
    return withConditionOwner(next, keeps ? owner : undefined);
  };
  const targetRows: BreadcrumbPickerRow<string>[] = peers.map((o) => ({
    key: idOf(o.condition), value: idOf(o.condition), name: targetName(o), breadcrumb: o.breadcrumb,
    disabled: idOf(o.condition) !== condition.id && !edit.accepts(swapped(o)),
  }));
  const pickTarget = (id: string) => {
    const option = peers.find((o) => idOf(o.condition) === id);
    if (option && id !== condition.id) edit.replace(swapped(option));
  };

  const ownerToken = (part: ClausePart) => {
    const reason = part.broken ? brokenReason(condition, part) : undefined;
    if (!picksOwner) {
      if (!reason) return text(part.text);
      return (
        <Tip tip={reason}>
          <span tabIndex={0} aria-label={t(($) => $.editor.requirementClause.brokenLabel, { name: plain(part.text), reason })} data-broken="" className="text-destructive">
            {text(part.text)}<TriangleAlert className="ml-1 inline h-3.5 w-3.5 align-text-bottom" aria-hidden />
          </span>
        </Tip>
      );
    }
    return (
      <SentenceListToken
        modal label={t(($) => $.editor.requirementClause.ownerLabel, { name: plain(part.text) })} search={t(($) => $.editor.requirementClause.searchOwners)} broken={reason}
        rows={ownerRows} value={currentOwner} onPick={pickOwner} renderText={text} plainText={plain}
      >{text(part.text)}</SentenceListToken>
    );
  };

  const itemVerbToken = (part: ClausePart, item: ItemCondition) => {
    // "Has equipped" is offered only for an item that fits a slot; the form in use always stays listed.
    const slotted = (ctx.options.items ?? []).some((o) => o.condition.kind === 'item' && o.condition.id === item.id && o.condition.status === 'equipped');
    return (
      <SentenceToken modal pickList label={t(($) => $.editor.requirementClause.verbLabel, { text: part.text })} editor={(close) => (
        <div className="space-y-1">
          {itemForms.map((form) => {
            const next = inForm(item, form);
            const current = form.status === item.status && form.not === !!item.not;
            const name = ctx.clausesOf(next, view).find((p) => p.role === 'verb')?.text ?? '';
            return (
              <Button
                key={`${form.status}:${form.not}`} type="button" size="sm" variant={current ? 'secondary' : 'ghost'} aria-pressed={current}
                disabled={!current && ((form.status === 'equipped' && !slotted) || !edit.accepts(next))}
                className="h-7 w-full justify-start" onClick={() => { close(); if (!current) edit.replace(next); }}
              >{name}</Button>
            );
          })}
        </div>
      )}>{part.text}</SentenceToken>
    );
  };

  const checksToken = (part: ClausePart, item: ItemCondition) => (
    <SentenceToken modal label={t(($) => $.editor.requirementClause.checksLabel, { text: part.text })} editor={
      <div className="flex flex-wrap items-center gap-1.5"><ItemConditionControls condition={item} accepts={edit.accepts} onChange={edit.replace} /></div>
    }>{part.text}</SentenceToken>
  );

  const verbToken = (part: ClausePart) => {
    if (condition.kind === 'item') return itemVerbToken(part, condition);
    const next = flipped(condition);
    return (
      <SentenceFlipToken label={t(($) => $.editor.requirementClause.changeTo, { text: flippedText(parts, ctx.clausesOf(next, view)) })} disabled={!edit.accepts(next)} onFlip={() => edit.replace(next)}>
        {part.text}
      </SentenceFlipToken>
    );
  };

  const targetToken = (part: ClausePart) => {
    const reason = part.broken ? brokenReason(condition, part) : undefined;
    const subjectless = !parts.some((p) => p.role === 'subject') && condition.kind !== 'playingAs';
    return (
      <SentenceListToken
        modal label={t(($) => $.editor.requirementClause.targetLabel, { name: plain(part.text) })} search={t(($) => $.editor.requirementClause.search)} broken={reason}
        rows={targetRows} value={condition.id} onPick={pickTarget} renderText={text} plainText={plain}
        header={(close) => (
          <>
            {subjectless && picksOwner && (
              // A Condition with no subject takes its owner here; once owned, the sentence gains its owner token.
              <div className="space-y-1 border-b p-1.5">
                <Meta as="p" className="px-1">{t(($) => $.editor.requirementClause.owner)}</Meta>
                {owners.map((o) => {
                  const key = conditionOwnerKey(o.owner);
                  const row = ownerRows.find((r) => r.key === key);
                  return (
                    <Button
                      key={key} type="button" size="sm" variant={key === currentOwner ? 'secondary' : 'ghost'} aria-pressed={key === currentOwner}
                      disabled={row?.disabled} className="h-7 w-full justify-start" onClick={() => { close(); pickOwner(key); }}
                    >{text(o.name)}</Button>
                  );
                })}
              </div>
            )}
            {condition.kind === 'item' && (
              <div className="flex flex-wrap items-center gap-1.5 border-b p-1.5">
                <ItemConditionControls condition={condition} accepts={edit.accepts} onChange={edit.replace} />
              </div>
            )}
            {ctx.opens(condition) && (
              <div className="border-b p-1.5">
                <Button
                  type="button" size="sm" variant="outline" className="h-7 w-full" disabled={!!reason && !part.why} aria-label={t(($) => $.editor.requirementClause.openNamed, { name: plain(part.text) })}
                  onClick={() => { close(); ctx.onOpen(condition); }}
                >{t(($) => $.editor.requirementClause.open)}</Button>
              </div>
            )}
          </>
        )}
      >{text(part.text)}</SentenceListToken>
    );
  };

  const statTokens = (part: ClausePart): ReactNode => {
    if (condition.kind !== 'stat') return text(part.text);
    if (part.role === 'comparison') {
      return <ComparisonToken word={part.text} operator={condition.operator} accepts={(operator) => edit.accepts({ ...condition, operator })} onPick={(operator) => edit.replace({ ...condition, operator })} />;
    }
    return (
      <NumberValueToken
        text={part.text} value={condition.value} unit={condition.unit}
        accepts={(change) => edit.accepts({ ...condition, ...change })}
        onNumber={(value) => edit.replace({ ...condition, value })} onUnit={(unit) => edit.replace({ ...condition, unit })}
      />
    );
  };

  return (
    <>
      {parts.map((part, i) => {
        const space = i > 0 && !part.attach ? ' ' : '';
        const token: ReactNode = part.role === 'subject' ? ownerToken(part)
          : part.role === 'verb' ? verbToken(part)
            : part.role === 'target' ? targetToken(part)
              : part.role === 'checks' && condition.kind === 'item' ? checksToken(part, condition)
                : part.role === 'comparison' || part.role === 'value' ? statTokens(part)
                  : text(part.text);
        // Parts have no ids; their order is fixed by kind.
        return <Fragment key={i}>{space}{token}</Fragment>;
      })}
    </>
  );
}

/** A time, weather or Opening Condition: a flip for its verb and one token over its set, whose popover holds the toggles. */
function SetClause({ condition, parts, edit, ctx, view }: {
  condition: SetCondition;
  parts: readonly ClausePart[];
  edit: ConditionEdit;
  ctx: ClauseContext;
  view: ClauseView;
}) {
  const { t } = useTranslation('editor');
  const plain = (s: string) => labelPlaceholders(s, ctx.placeholders);
  const next = flipped(condition);
  const controls = (() => {
    switch (condition.kind) {
      case 'time': return <TimeConditionControls condition={condition} accepts={edit.accepts} onChange={edit.replace} />;
      case 'weather': return ctx.options.weatherKinds && <WeatherConditionControls condition={condition} kinds={ctx.options.weatherKinds} accepts={edit.accepts} onChange={edit.replace} />;
      case 'opening': return ctx.options.openings && <OpeningConditionControls condition={condition} groups={ctx.options.openings} accepts={edit.accepts} onChange={edit.replace} />;
    }
  })();
  return (
    <>
      {parts.map((part, i) => {
        const space = i > 0 ? ' ' : '';
        const text = <PlaceholderText text={part.text} placeholders={ctx.placeholders} />;
        const token: ReactNode = part.role === 'verb' ? (
          <SentenceFlipToken label={t(($) => $.editor.requirementClause.changeTo, { text: flippedText(parts, ctx.clausesOf(next, view)) })} disabled={!edit.accepts(next)} onFlip={() => edit.replace(next)}>
            {part.text}
          </SentenceFlipToken>
        ) : part.role === 'set' ? (
          <SentenceToken
            modal wide label={setLabel(condition.kind, plain(part.text))} broken={part.broken ? brokenReason(condition, part) : undefined}
            editor={controls && <div className="flex flex-wrap items-center gap-1.5">{controls}</div>}
          >{text}</SentenceToken>
        ) : text;
        return <Fragment key={i}>{space}{token}</Fragment>;
      })}
    </>
  );
}

/** A World Option Condition as tokens: the Option swap list, a verb flip (choice), a comparison (number) and a value
 *  token: a value list, a number box, or an on/off flip. */
function OptionClause({ condition, parts, edit, ctx }: {
  condition: OptionCondition;
  parts: readonly ClausePart[];
  edit: ConditionEdit;
  ctx: ClauseContext;
}) {
  const { t } = useTranslation('editor');
  const text = (s: string) => <PlaceholderText text={s} placeholders={ctx.placeholders} />;
  const plain = (s: string) => labelPlaceholders(s, ctx.placeholders);
  const choices = ctx.options.worldOptions ?? [];
  const worldOption = choices.find((o) => idOf(o.condition) === condition.id)?.worldOption;
  const type = worldOption?.type ?? (condition.operator !== undefined ? 'number' : condition.valueId !== undefined ? 'choice' : 'boolean');

  const targetRows: BreadcrumbPickerRow<string>[] = choices.map((o) => ({
    key: idOf(o.condition), value: idOf(o.condition), name: o.label,
    disabled: idOf(o.condition) !== condition.id && !edit.accepts(o.condition),
  }));
  const pickTarget = (id: string) => {
    const option = choices.find((o) => idOf(o.condition) === id);
    // The new Option starts on its own default value.
    if (option && id !== condition.id) edit.replace(option.condition);
  };

  const targetToken = (part: ClausePart) => {
    const reason = part.broken ? brokenReason(condition, part) : undefined;
    return (
      <SentenceListToken
        modal label={t(($) => $.editor.requirementClause.targetLabel, { name: plain(part.text) })} search={t(($) => $.editor.requirementClause.search)} broken={reason}
        rows={targetRows} value={condition.id} onPick={pickTarget} renderText={text} plainText={plain}
        header={(close) => ctx.opens(condition) && (
          <div className="border-b p-1.5">
            <Button
              type="button" size="sm" variant="outline" className="h-7 w-full" disabled={!!reason && !part.why} aria-label={t(($) => $.editor.requirementClause.openNamed, { name: plain(part.text) })}
              onClick={() => { close(); ctx.onOpen(condition); }}
            >{t(($) => $.editor.requirementClause.open)}</Button>
          </div>
        )}
      >{text(part.text)}</SentenceListToken>
    );
  };

  const valueToken = (part: ClausePart) => {
    const reason = part.broken ? brokenReason(condition, part, type === 'preset' ? undefined : type) : undefined;
    if (type === 'number') {
      return (
        <NumberValueToken
          text={part.text} value={condition.value ?? 0} broken={reason}
          accepts={({ value }) => value !== undefined && Number.isInteger(value) && edit.accepts({ ...condition, value })}
          onNumber={(value) => edit.replace({ ...condition, value })}
        />
      );
    }
    if (type === 'boolean') {
      const next = flipped(condition);
      return (
        <SentenceFlipToken label={condition.not ? t(($) => $.editor.requirementClause.changeToOn) : t(($) => $.editor.requirementClause.changeToOff)} disabled={!edit.accepts(next)} broken={reason} onFlip={() => edit.replace(next)}>
          {part.text}
        </SentenceFlipToken>
      );
    }
    if (worldOption?.type !== 'choice') return text(part.text);
    const pick = (valueId: string): OptionCondition =>
      ({ ...condition, valueId, valueName: worldOption.values.find((v) => v.id === valueId)?.name ?? condition.valueName });
    const rows: BreadcrumbPickerRow<string>[] = worldOption.values.map((v) => ({
      key: v.id, value: v.id, name: v.name, disabled: v.id !== condition.valueId && !edit.accepts(pick(v.id)),
    }));
    return (
      <SentenceListToken
        modal label={t(($) => $.editor.requirementClause.valueLabel, { name: plain(part.text) })} search={t(($) => $.editor.requirementClause.searchValues)} broken={reason}
        rows={rows} value={condition.valueId} onPick={(id) => { if (id !== condition.valueId) edit.replace(pick(id)); }} renderText={text} plainText={plain}
      >{text(part.text)}</SentenceListToken>
    );
  };

  const verbToken = (part: ClausePart) => {
    const next = flipped(condition);
    return (
      <SentenceFlipToken label={condition.not ? t(($) => $.editor.requirementClause.changeToIs) : t(($) => $.editor.requirementClause.changeToIsNot)} disabled={!edit.accepts(next)} onFlip={() => edit.replace(next)}>
        {part.text}
      </SentenceFlipToken>
    );
  };

  return (
    <>
      {parts.map((part, i) => {
        const space = i > 0 && !part.attach ? ' ' : '';
        const token: ReactNode = part.role === 'target' ? targetToken(part)
          : part.role === 'verb' ? verbToken(part)
            : part.role === 'comparison'
              ? <ComparisonToken word={part.text} operator={condition.operator ?? '='} accepts={(operator) => edit.accepts({ ...condition, operator })} onPick={(operator) => edit.replace({ ...condition, operator })} />
              : part.role === 'value' ? valueToken(part) : text(part.text);
        return <Fragment key={i}>{space}{token}</Fragment>;
      })}
    </>
  );
}
