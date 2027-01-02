import { useId, type ReactNode } from 'react';
import { Plus, TriangleAlert, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { formatList } from '@/i18n/formatLocale';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { Button } from '@/components/ui/button';
import { DESTRUCTIVE_ROW_ACTION_HOVER } from '@/components/EditorRow';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Hint } from '@/components/ui/typography';
import { Tip } from '@/components/ui/tooltip';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { WorldInput } from '@/components/editor/WorldField';
import { fieldFrame } from '@/lib/historyField';
import { bodyInForce, startingEquipGap, type StartingEquipGap } from '@/lib/bodies';
import { placementsAt, wholeCount } from '@/lib/items';
import { itemsInTabOrder } from '@/lib/itemGroupTree';
import { labelPlaceholders } from '@/lib/placementLetters';
import { randomUUID } from '@/lib/uuid';
import type { Item, Placement, PlacementWhere } from '@/types';

/** The select value for no chosen slot. */
const FIRST_FREE = 'first-free';

interface PlacementsSectionProps {
  where: PlacementWhere;
  label: string;
  /** A line under the label, where the label would mislead. */
  hint?: string;
}

/** Why a row's starting equip will start carried, in the author's words. */
const gapText = (gap: StartingEquipGap, item: string, slotName: (slotId: string) => string): string => {
  switch (gap.kind) {
    case 'noBody': return i18n.t(($) => $.editor.placementsSection.gapNoBody, { item });
    case 'noSlot': {
      const slots = formatList(gap.slotIds.map(slotName), 'disjunction');
      return gap.body.name
        ? i18n.t(($) => $.editor.placementsSection.gapNoSlot, { body: gap.body.name, slots, item })
        : i18n.t(($) => $.editor.placementsSection.gapNoSlotThisBody, { slots, item });
    }
  }
};

/** A row control's accessible name. */
type RowControl = 'item' | 'quantity' | 'hidden' | 'equipped' | 'slot' | 'delete';

/** A row control's name after its item, and after its list's `owner` when the rows name one. */
function rowControlLabel(control: RowControl, item: string, owner: string): string {
  switch (control) {
    case 'item': return owner
      ? i18n.t(($) => $.editor.placementsSection.ownerItemControl, { owner })
      : i18n.t(($) => $.editor.placementsSection.itemControl);
    case 'quantity': return owner
      ? i18n.t(($) => $.editor.placementsSection.ownerQuantity, { owner, item })
      : i18n.t(($) => $.editor.placementsSection.quantity, { item });
    case 'hidden': return owner
      ? i18n.t(($) => $.editor.placementsSection.ownerHiddenControl, { owner, item })
      : i18n.t(($) => $.editor.placementsSection.hiddenControl, { item });
    case 'equipped': return owner
      ? i18n.t(($) => $.editor.placementsSection.ownerEquippedControl, { owner, item })
      : i18n.t(($) => $.editor.placementsSection.equippedControl, { item });
    case 'slot': return owner
      ? i18n.t(($) => $.editor.placementsSection.ownerSlot, { owner, item })
      : i18n.t(($) => $.editor.placementsSection.slot, { item });
    case 'delete': return owner
      ? i18n.t(($) => $.editor.placementsSection.ownerDeleteRow, { owner, item })
      : i18n.t(($) => $.editor.placementsSection.deleteRow, { item });
  }
}

/** `p` with its starting slot set, or back to the first free one when `slotId` is absent. */
const withSlot = (p: Placement, slotId: string | undefined): Placement => {
  const { slotId: _drop, ...rest } = p;
  return slotId ? { ...rest, slotId } : rest;
};

/** `p` with the optional flag on, or without it. Unticking Equipped also clears the starting slot. */
const withFlag = (p: Placement, flag: 'hidden' | 'equipped', on: boolean): Placement => {
  const { [flag]: _drop, ...rest } = p;
  if (on) return { ...rest, [flag]: true };
  return flag === 'equipped' ? withSlot(rest, undefined) : rest;
};

/** Starting placement rows: item, quantity, Hidden and, on an owner, Equipped per row. `recipient` adds a control
 *  that moves a row to another place; absent, every row stays at `where`. */
export function PlacementRows({ rows, onRowsChange, where, recipient, ariaPrefix = '', labelledBy }: {
  rows: readonly Placement[];
  onRowsChange: (next: Placement[]) => void;
  /** Where a new row goes. */
  where: PlacementWhere;
  recipient?: (p: Placement, onWhere: (where: PlacementWhere) => void) => ReactNode;
  /** Names each control after its list ("On Sword Quantity"), with its trailing space. */
  ariaPrefix?: string;
  labelledBy?: string;
}) {
  const { t } = useTranslation(['editor', 'shared']);
  const worldItems = useAuthoredWorld('items');
  const itemGroups = useAuthoredWorld('itemGroups');
  const placeholders = useDerivedWorld('allPlaceholders');
  const slots = useAuthoredWorld('slots');
  const bodies = useAuthoredWorld('bodies');
  const entities = useAuthoredWorld('entities');
  const items = itemsInTabOrder(itemGroups, worldItems);
  const itemOf = (itemId: string) => items.find((i) => i.id === itemId);
  const name = (itemId: string) => labelPlaceholders(itemOf(itemId)?.name ?? '', placeholders) || t(($) => $.editor.placementsSection.unnamedItem);
  const owner = ariaPrefix.trim();
  const aria = (p: Placement, control: RowControl) => rowControlLabel(control, name(p.source.itemId), owner);
  /** The rule a row can equip under: its item's, never at a location. */
  const ruleOf = (at: PlacementWhere, item: Item | undefined) => (at.kind !== 'location' ? item?.slotRule : undefined);
  const slotName = (slotId: string) => slots.find((slot) => slot.id === slotId)?.name ?? '';

  const update = (next: Placement) => onRowsChange(rows.map((p) => (p.id === next.id ? next : p)));
  const remove = (id: string) => onRowsChange(rows.filter((p) => p.id !== id));
  const add = () => {
    if (!items[0]) return;
    onRowsChange([...rows, { id: randomUUID(), where, quantity: 1, source: { kind: 'item', itemId: items[0].id } }]);
  };

  return (
    <>
      {rows.length > 0 && (
        <ul aria-labelledby={labelledBy} className="space-y-2">
          {rows.map((p) => {
            const item = itemOf(p.source.itemId);
            const rule = ruleOf(p.where, item);
            const owner = p.where.kind === 'location' ? undefined : p.where;
            const held = new Set(owner && bodyInForce({ bodies, entities }, owner, undefined)?.entries.map((e) => e.slotId));
            const gap = p.equipped && rule && owner ? startingEquipGap({ bodies, entities }, owner, rule, p.slotId) : null;
            const warn = gap && gapText(gap, name(p.source.itemId), slotName);
            return (
              <li key={p.id} className="space-y-1">
                <div className="flex items-center gap-2">
                  <Select
                    value={p.source.itemId}
                    onValueChange={(itemId) => update({
                      ...withFlag(p, 'equipped', !!p.equipped && !!ruleOf(p.where, itemOf(itemId))), source: { kind: 'item', itemId },
                    })}
                  >
                    <SelectTrigger className="min-w-0 flex-1" aria-label={aria(p, 'item')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {items.map((i) => <SelectItem key={i.id} value={i.id}>{name(i.id)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {recipient?.(p, (next) => update({ ...withFlag(p, 'equipped', !!p.equipped && !!ruleOf(next, item)), where: next }))}
                  <WorldInput
                    aria-label={aria(p, 'quantity')}
                    type="number"
                    min={1}
                    className="w-20"
                    value={p.quantity}
                    onChange={(e) => {
                      const typed = wholeCount(e.target.value);
                      if (typed !== undefined) update({ ...p, quantity: Math.max(1, typed) });
                    }}
                  />
                  <Label className="flex items-center gap-1.5 font-normal">
                    <Checkbox
                      aria-label={aria(p, 'hidden')}
                      checked={!!p.hidden}
                      onCheckedChange={(checked) => update(withFlag(p, 'hidden', checked === true))}
                    />
                    {t(($) => $.editor.placementsSection.hidden)}
                  </Label>
                  {rule && (
                    <Label className="flex items-center gap-1.5 font-normal">
                      <Checkbox
                        aria-label={aria(p, 'equipped')}
                        checked={!!p.equipped}
                        onCheckedChange={(checked) => update(withFlag(p, 'equipped', checked === true))}
                      />
                      {t(($) => $.editor.placementsSection.equipped)}
                    </Label>
                  )}
                  {p.equipped && rule?.mode === 'either' && rule.slotIds.length >= 2 && (
                    <Select value={p.slotId && rule.slotIds.includes(p.slotId) ? p.slotId : FIRST_FREE} onValueChange={(slotId) => update(withSlot(p, slotId === FIRST_FREE ? undefined : slotId))}>
                      <SelectTrigger className="w-40" aria-label={aria(p, 'slot')}>
                        {/* A named slot the Body lacks has no item, so the trigger names it and the warning explains. */}
                        <SelectValue>{p.slotId && rule.slotIds.includes(p.slotId) ? slotName(p.slotId) || t(($) => $.editor.placementsSection.unnamedSlot) : t(($) => $.editor.placementsSection.firstFreeSlot)}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={FIRST_FREE}>{t(($) => $.editor.placementsSection.firstFreeSlot)}</SelectItem>
                        {rule.slotIds.filter((id) => held.has(id)).map((id) => <SelectItem key={id} value={id}>{slotName(id) || t(($) => $.editor.placementsSection.unnamedSlot)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                  <Tip tip={t(($) => $.shared.buttons.delete)}>
                    <Button variant="ghost" size="icon" className={DESTRUCTIVE_ROW_ACTION_HOVER} aria-label={aria(p, 'delete')} onClick={() => remove(p.id)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </Tip>
                </div>
                {warn && (
                  <p role="status" className="flex items-start gap-1 text-helper text-warning">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                    {warn}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Button variant="outline" size="sm" onClick={add} disabled={!items.length}>
        <Plus className="mr-1 h-4 w-4" aria-hidden />{t(($) => $.editor.placementsSection.addItem)}
      </Button>
    </>
  );
}

/** The starting Item Instances placed at one place. */
const PlacementsSection = ({ where, label, hint }: PlacementsSectionProps) => {
  const { t } = useTranslation('editor');
  const items = useAuthoredWorld('items');
  const placements = useAuthoredWorld('placements');
  const { setPlacements } = useWorldActions();
  const labelId = useId();
  const rows = placementsAt(placements, where);
  // Edited rows keep their place in the world's list; a new row goes on the end.
  const onRowsChange = (next: Placement[]) => {
    const before = new Set(rows.map((p) => p.id));
    const byId = new Map(next.map((p) => [p.id, p]));
    setPlacements([
      ...placements.flatMap((p) => (!before.has(p.id) ? [p] : byId.has(p.id) ? [byId.get(p.id) as Placement] : [])),
      ...next.filter((p) => !before.has(p.id)),
    ]);
  };

  return (
    <div
      className="space-y-2"
      // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
      {...fieldFrame('placements')}
    >
      <Label id={labelId}>{label}</Label>
      {items.length > 0 && hint && <Hint>{hint}</Hint>}
      {items.length === 0 && <Hint>{t(($) => $.editor.placementsSection.addItemsFirst)}</Hint>}
      <PlacementRows rows={rows} onRowsChange={onRowsChange} where={where} labelledBy={labelId} />
    </div>
  );
};

export default PlacementsSection;
