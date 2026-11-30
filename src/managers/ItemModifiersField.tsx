import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Hint } from '@/components/ui/typography';
import { ITEM_WHEN_LABEL } from '@/lib/items';
import type { Item, ItemModifierRow, ItemTiming } from '@/types';
import { ModifierRowsEditor } from './ModifierRowsEditor';

/** The item's When groups, in the order the editor lists them, each with its hint. */
const GROUPS: { when: ItemTiming; hint: string }[] = [
  { when: 'equipped', hint: 'Changes the owner while the item is equipped' },
  { when: 'owned', hint: 'Changes the owner while the owner has the item' },
  { when: 'firstObtain', hint: 'Changes the owner once, the first time the owner gets one' },
  { when: 'used', hint: 'Changes the owner each time the owner uses the item' },
];

/** The item's rows as one list, grouped by When. First Obtain and After Use rows set how long they last. */
export function ItemModifiersField({ item, apply, onOpenEffects }: {
  item: Item;
  apply: (patch: Partial<Item>) => void;
  /** Opens the World Editor's Effects tab; absent, the hint names it without a link. */
  onOpenEffects?: () => void;
}) {
  /** `item.modifiers` with the rows of `when` replaced by `rows`, every other row in place. */
  const write = (when: ItemTiming, rows: ItemModifierRow[]) => {
    const others = item.modifiers.filter((row) => row.when !== when);
    apply({ modifiers: [...others, ...rows] });
  };
  return (
    <div className="space-y-6">
      <Hint>
        Add Effects on the{' '}
        {onOpenEffects
          ? <Button variant="link" className="h-auto p-0 text-helper font-semibold" onClick={onOpenEffects}>Effects</Button>
          : <b>Effects</b>}{' '}
        tab under <b>Combat</b>
      </Hint>
      {GROUPS.map(({ when, hint }) => (
        <section key={when} className="space-y-2" aria-label={ITEM_WHEN_LABEL[when]}>
          <Label>{ITEM_WHEN_LABEL[when]}</Label>
          <Hint>{hint}</Hint>
          <ModifierRowsEditor
            rows={item.modifiers.filter((row) => row.when === when)}
            onChange={(rows) => write(when, rows)}
            once={when === 'firstObtain' || when === 'used'}
            adopt={(row) => ({ ...row, when })}
          />
        </section>
      ))}
    </div>
  );
}
