import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { BreadcrumbPickerList } from '@/components/ui/breadcrumb-picker';
import { QuietTrashButton } from '@/components/ui/quiet-trash-button';
import { SentenceFlipToken, SentenceToken } from '@/components/ui/sentence-token';
import { Hint } from '@/components/ui/typography';
import { tagKey } from '@/lib/effects';
import { fieldFrame } from '@/lib/historyField';
import { SKILL_FACETS } from '@/lib/skills';
import { randomUUID } from '@/lib/uuid';
import type { SkillRemovePick, SkillRemoveRow, SkillRow } from '@/types';
import { AddModifierMenu } from './AddModifierMenu';
import type { FacetSet } from './ItemEffectsFields';
import { ModifierSentence } from './ModifierSentence';
import { useModifierWorld } from './modifierWorld';
import { useStrengthTokens } from './StatTermEditor';

const FACETS: FacetSet = {
  choices: SKILL_FACETS.map((value) => ({
    value,
    get label() {
      return value === 'max' ? i18n.t(($) => $.editor.itemEffectsFields.facetMax) : i18n.t(($) => $.editor.itemEffectsFields.facetValue);
    },
  })),
  width: 'w-28',
};

/** The row kinds a Skill holds, in the order the Add menu offers them. */
const rowKinds: readonly SkillRow['kind'][] = ['stat', 'effect', 'removeEffects'];

/** A new row of `kind`, on the target; one that names an Effect starts on `effectId`. */
const blankRow = (kind: SkillRow['kind'], effectId: string): SkillRow => {
  const id = randomUUID();
  switch (kind) {
    case 'stat': return { id, kind, statId: '', facet: 'value', amount: 0 };
    case 'effect': return { id, kind, effectId };
    case 'removeEffects': return { id, kind, pick: { kind: 'effect', effectId } };
  }
};

/** A pick's key in the list: tags match without case. */
// eslint-disable-next-line i18next/no-literal-string -- list key, not text
const pickKey = (pick: SkillRemovePick) => (pick.kind === 'effect' ? `effect:${pick.effectId}` : `tag:${tagKey(pick.tag)}`);

/** "remove Poison", or "remove every Effect tagged “curse”". The token picks an Effect or a tag. */
function RemoveSentence({ row, lead, onChange, onRemove }: {
  row: SkillRemoveRow;
  lead: ReactNode;
  onChange: (row: SkillRemoveRow) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation('editor');
  const { effects, label } = useModifierWorld();
  const effectName = (id: string) => {
    const effect = effects.find((e) => e.id === id);
    return effect ? label(effect.name) || t(($) => $.editor.modifierSentence.unnamedEffect) : t(($) => $.editor.skillRows.anEffect);
  };
  const name = row.pick.kind === 'effect' ? effectName(row.pick.effectId) : t(($) => $.editor.skillRows.tagged, { tag: row.pick.tag });
  // The row's own tag stays in the list after its last Effect drops it.
  const tags = new Map([...effects.flatMap((e) => e.tags ?? []), ...(row.pick.kind === 'tag' ? [row.pick.tag] : [])].map((tag) => [tagKey(tag), tag]));
  const choices = (picks: SkillRemovePick[], nameOf: (pick: SkillRemovePick) => string) =>
    picks.map((pick) => ({ key: pickKey(pick), value: pickKey(pick), name: nameOf(pick), pick }));
  const effectRows = choices(effects.map((e) => ({ kind: 'effect', effectId: e.id })), (pick) => (pick.kind === 'effect' ? effectName(pick.effectId) : ''));
  const tagRows = choices([...tags.values()].map((tag) => ({ kind: 'tag', tag })), (pick) => (pick.kind === 'tag' ? pick.tag : ''));

  return (
    <div className="flex items-start justify-between gap-2">
      <p className="min-w-0 text-label leading-8">
        <Trans
          t={t} i18nKey={($) => $.editor.skillRows.remove}
          components={{
            lead: <>{lead}</>,
            pick: (
              <span {...fieldFrame('rows', row.id, 'pick')}>
                <SentenceToken
                  label={t(($) => $.editor.skillRows.pickLabel, { name })} flush pickList
                  editor={(close) => (
                    <BreadcrumbPickerList
                      sections={[
                        { heading: t(($) => $.editor.skillRows.effects), rows: effectRows },
                        ...(tagRows.length ? [{ heading: t(($) => $.editor.skillRows.tags), rows: tagRows }] : []),
                      ]}
                      value={pickKey(row.pick)}
                      searchPlaceholder={t(($) => $.editor.skillRows.searchEffects)}
                      onPick={(key) => {
                        const picked = [...effectRows, ...tagRows].find((choice) => choice.key === key);
                        if (picked) onChange({ ...row, pick: picked.pick });
                        close();
                      }}
                    />
                  )}
                >{name}</SentenceToken>
              </span>
            ),
          }}
        />
      </p>
      <QuietTrashButton label={t(($) => $.editor.skillRows.removeRow)} onClick={onRemove} />
    </div>
  );
}

/** A Skill's result rows as sentences, each led by whom it acts on; "Add a result…" ends the list. */
export function SkillResultsField({ rows, onChange, onOpenEffects, scaling }: {
  rows: readonly SkillRow[];
  onChange: (rows: SkillRow[]) => void;
  /** Opens the World Editor's Effects tab; absent, the Add menu names it without a link. */
  onOpenEffects?: () => void;
  /** Lets amounts and powers grow with stats. `manyTargets` = the Skill can reach more than one target. */
  scaling?: { manyTargets: boolean };
}) {
  const { t } = useTranslation('editor');
  const { effects } = useModifierWorld();
  const strength = useStrengthTokens(scaling?.manyTargets ?? false);
  const replace = (id: string, next: SkillRow | null) => onChange(rows.flatMap((row) => (row.id === id ? (next ? [next] : []) : [row])));

  const leadOf = (row: SkillRow): ReactNode => {
    const { on, ...rest } = row;
    return (
      <>
        {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
        <span {...fieldFrame('rows', row.id, 'on')}>
          <SentenceFlipToken
            label={on === 'user' ? t(($) => $.editor.skillRows.changeToTarget) : t(($) => $.editor.skillRows.changeToUser)}
            onFlip={() => replace(row.id, on === 'user' ? rest : { ...rest, on: 'user' })}
          >{on === 'user' ? t(($) => $.editor.skillRows.onUser) : t(($) => $.editor.skillRows.onTarget)}</SentenceFlipToken>
        </span>
        {', '}
      </>
    );
  };
  const sentence = (row: SkillRow) => {
    const edits = { lead: leadOf(row), onChange: (next: SkillRow) => replace(row.id, next), onRemove: () => replace(row.id, null) };
    if (row.kind === 'removeEffects') return <RemoveSentence key={row.id} row={row} {...edits} />;
    // eslint-disable-next-line i18next/no-literal-string -- a record field name for history frames, not text
    const shared = { ...edits, list: 'rows' };
    // A stat row acts at once and has no duration; an Apply Effect row has its power and duration.
    return row.kind === 'stat'
      ? <ModifierSentence key={row.id} row={row} once={false} facets={FACETS} {...shared} strength={scaling && strength.amount(row, shared.onChange)} />
      : <ModifierSentence key={row.id} row={row} once {...shared} strength={scaling && strength.power(row, shared.onChange)} />;
  };

  return (
    <div className="space-y-1">
      {rows.length ? <div className="space-y-0.5">{rows.map(sentence)}</div> : <Hint>{t(($) => $.editor.skillRows.noResultsYet)}</Hint>}
      <AddModifierMenu
        kinds={rowKinds} label={t(($) => $.editor.skillRows.addResult)} onOpenEffects={onOpenEffects}
        onAdd={(kind) => onChange([...rows, blankRow(kind, effects[0]?.id ?? '')])}
      />
    </div>
  );
}
