import { SentenceListToken } from '@/components/ui/sentence-token';
import { Hint } from '@/components/ui/typography';
import { fieldFrame } from '@/lib/historyField';
import { ITEM_WHEN_LABEL } from '@/lib/items';
import type { Item, ItemModifierRow, ItemTiming } from '@/types';
import { AddModifierMenu, type AddModifierWhen } from './AddModifierMenu';
import { ModifierSentence, blankModifierRow, withDuration } from './ModifierSentence';
import { useModifierWorld } from './modifierWorld';

/** The item's Whens, in the order the list sorts by, each with its hint. */
const WHENS: AddModifierWhen<ItemTiming>[] = [
  { value: 'equipped', label: ITEM_WHEN_LABEL.equipped, hint: 'Changes the owner while the item is equipped' },
  { value: 'owned', label: ITEM_WHEN_LABEL.owned, hint: 'Changes the owner while the owner has the item' },
  { value: 'firstObtain', label: ITEM_WHEN_LABEL.firstObtain, hint: 'Changes the owner once, the first time the owner gets one' },
  { value: 'used', label: ITEM_WHEN_LABEL.used, hint: 'Changes the owner each time the owner uses the item' },
];

/** How a When starts its sentence. */
const WHEN_PHRASE: Record<ItemTiming, string> = {
  equipped: 'While equipped', owned: 'While owned', firstObtain: 'On first obtain', used: 'After use',
};

/** Whether rows of `when` act once, and so last for a time. */
const actsOnce = (when: ItemTiming) => when === 'firstObtain' || when === 'used';

/** The item's rows as sentences, grouped by When with space between groups; "Add a modifier…" ends the list. */
export function ItemModifiersField({ item, apply, onOpenEffects }: {
  item: Item;
  apply: (patch: Partial<Item>) => void;
  /** Opens the World Editor's Effects tab; absent, the Add menu names it without a link. */
  onOpenEffects?: () => void;
}) {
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
      {!groups.length && <Hint>No modifiers yet</Hint>}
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
                      <span {...fieldFrame('modifiers', row.id, 'when')}>
                        <SentenceListToken
                          label={`When: ${WHEN_PHRASE[row.when]}`} search="Search Whens" value={row.when} onPick={(next) => moveTo(row, next)}
                          rows={WHENS.map(({ value, label }) => {
                            const full = row.kind === 'body' && value !== row.when && hasBody(value);
                            return { key: value, value, name: label, disabled: full, hint: full ? 'Has a Body' : undefined };
                          })}
                        >{WHEN_PHRASE[row.when]}</SentenceListToken>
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
        whens={WHENS} onOpenEffects={onOpenEffects} onAdd={add}
        hasBody={hasBody}
      />
    </div>
  );
}
