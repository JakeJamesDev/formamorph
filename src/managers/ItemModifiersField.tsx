import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { SentenceListToken } from '@/components/ui/sentence-token';
import { i18n } from '@/i18n/instance';
import { Hint } from '@/components/ui/typography';
import { fieldFrame } from '@/lib/historyField';
import { ITEM_WHEN_LABEL, itemHoldsRow } from '@/lib/items';
import type { Item, ItemModifierRow, ItemTiming } from '@/types';
import { AddModifierMenu, type AddModifierWhen } from './AddModifierMenu';
import { MODIFIER_KINDS, ModifierSentence, blankModifierRow, withDuration } from './ModifierSentence';
import { useModifierWorld } from './modifierWorld';

/** The item's Whens, in the order the list sorts by, each with its hint. */
const WHENS: AddModifierWhen<ItemTiming>[] = [
  { value: 'equipped', get label() { return ITEM_WHEN_LABEL.equipped; }, get hint() { return i18n.t(($) => $.editor.itemModifiersField.equippedHint); } },
  { value: 'owned', get label() { return ITEM_WHEN_LABEL.owned; }, get hint() { return i18n.t(($) => $.editor.itemModifiersField.ownedHint); } },
  { value: 'firstObtain', get label() { return ITEM_WHEN_LABEL.firstObtain; }, get hint() { return i18n.t(($) => $.editor.itemModifiersField.firstObtainHint); } },
  { value: 'used', get label() { return ITEM_WHEN_LABEL.used; }, get hint() { return i18n.t(($) => $.editor.itemModifiersField.usedHint); } },
];

/** How a When starts its sentence. */
function whenPhrase(t: TFunction<'editor'>, when: ItemTiming): string {
  switch (when) {
    case 'equipped': return t(($) => $.editor.itemModifiersField.equippedPhrase);
    case 'owned': return t(($) => $.editor.itemModifiersField.ownedPhrase);
    case 'firstObtain': return t(($) => $.editor.itemModifiersField.firstObtainPhrase);
    case 'used': return t(($) => $.editor.itemModifiersField.usedPhrase);
  }
}

/** The When token's name: its phrase after "When:". */
function whenTokenLabel(t: TFunction<'editor'>, when: ItemTiming): string {
  switch (when) {
    case 'equipped': return t(($) => $.editor.itemModifiersField.equippedToken);
    case 'owned': return t(($) => $.editor.itemModifiersField.ownedToken);
    case 'firstObtain': return t(($) => $.editor.itemModifiersField.firstObtainToken);
    case 'used': return t(($) => $.editor.itemModifiersField.usedToken);
  }
}

/** Whether rows of `when` act once, and so last for a time. */
const actsOnce = (when: ItemTiming) => when === 'firstObtain' || when === 'used';

/** The item's rows as sentences, grouped by When with space between groups; "Add a modifier…" ends the list. */
export function ItemModifiersField({ item, apply, onOpenEffects, onOpenSkills }: {
  item: Item;
  apply: (patch: Partial<Item>) => void;
  /** Opens the World Editor's Effects tab; absent, the Add menu names it without a link. */
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab; absent, the Add menu names it without a link. */
  onOpenSkills?: () => void;
}) {
  const { t } = useTranslation('editor');
  const { effects } = useModifierWorld();
  const groups = WHENS.map(({ value }) => ({ when: value, rows: item.modifiers.filter((row) => row.when === value) }))
    .filter((group) => group.rows.length);
  const hasBody = (when: ItemTiming | undefined) => item.modifiers.some((row) => row.when === when && row.kind === 'body');
  const replace = (id: string, next: ItemModifierRow | null) =>
    apply({ modifiers: item.modifiers.flatMap((row) => (row.id === id ? (next ? [next] : []) : [row])) });
  /** Moves `row` to the end of `when`'s rows; a When that acts all the time drops its duration. */
  const moveTo = (row: ItemModifierRow, when: ItemTiming) => {
    if (when === row.when) return;
    const moved = actsOnce(when) ? { ...row, when } : withDuration({ ...row, when }, undefined);
    apply({ modifiers: [...item.modifiers.filter((r) => r.id !== row.id), moved] });
  };
  const add = (kind: ItemModifierRow['kind'], when: ItemTiming | undefined) => {
    if (!when) return;
    apply({ modifiers: [...item.modifiers, { ...blankModifierRow(kind, effects[0]?.id ?? ''), when }] });
  };

  return (
    <div className="space-y-1">
      {!groups.length && <Hint>{t(($) => $.editor.itemModifiersField.noModifiersYet)}</Hint>}
      {groups.length > 0 && (
        <div className="space-y-4">
          {groups.map(({ when, rows }) => (
            <section key={when} aria-label={ITEM_WHEN_LABEL[when]} className="space-y-0.5">
              {rows.map((row) => (
                <ModifierSentence
                  key={row.id} row={row} once={actsOnce(row.when)}
                  onChange={(next) => replace(row.id, next)} onRemove={() => replace(row.id, null)}
                  lead={(
                    <>
                      {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
                      <span {...fieldFrame('modifiers', row.id, 'when')}>
                        <SentenceListToken
                          label={whenTokenLabel(t, row.when)} search={t(($) => $.editor.itemModifiersField.searchWhens)}
                          value={row.when} onPick={(next) => moveTo(row, next)}
                          rows={WHENS.map(({ value, label }) => {
                            const hint = !itemHoldsRow(row.kind, value) ? t(($) => $.editor.itemModifiersField.notForSkills)
                              : row.kind === 'body' && value !== row.when && hasBody(value) ? t(($) => $.editor.itemModifiersField.hasBody) : undefined;
                            return { key: value, value, name: label, disabled: !!hint, hint };
                          })}
                        >{whenPhrase(t, row.when)}</SentenceListToken>
                      </span>
                      {', '}
                    </>
                  )}
                />
              ))}
            </section>
          ))}
        </div>
      )}
      <AddModifierMenu
        whens={WHENS} kinds={MODIFIER_KINDS} offers={itemHoldsRow} onOpenEffects={onOpenEffects} onOpenSkills={onOpenSkills} onAdd={add}
        hasBody={hasBody}
      />
    </div>
  );
}
