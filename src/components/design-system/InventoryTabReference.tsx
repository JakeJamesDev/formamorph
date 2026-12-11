import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Tabs } from '@/components/ui/tabs';
import { Hint, Meta } from '@/components/ui/typography';
import { InventoryTab } from '@/components/game/InventoryTab';
import type { ItemEditing } from '@/components/modals/ItemModal';
import type { BalanceRow } from '@/lib/currency';
import { CollapsingTabsList } from '@/components/ui/collapsing-tabs-list';
import { applyInventoryOps, type InventoryOp } from '@/lib/inventory';
import { EffectIcon, ItemIcon, LocationIcon, StatIcon, TraitIcon } from '@/lib/elementIcons';
import { randomUUID } from '@/lib/uuid';
import { bodySlots, parseBodies } from '@/lib/bodies';
import { editedSlotOf, editRuntimeItem, NO_ITEM_REDOS, setRuntimeItem, withUndoneEdit, type EditedItem } from '@/lib/inventory/edit';
import { actionItemKey, type ItemEditFacts } from '@/lib/actionList';
import type { Body, Item, ItemInstance, RuntimeItem, Slot } from '@/types';

const SLOTS: Slot[] = [{ id: 'hand', name: 'Main Hand' }, { id: 'off-hand', name: 'Off Hand' }, { id: 'ring', name: 'Ring' }];
const BODIES: Body[] = parseBodies([{
  id: 'humanoid', name: 'Humanoid', backdrop: { kind: 'humanoid' }, aspect: 0.5,
  entries: [
    { slotId: 'hand', boxes: [{ x: 0.02, y: 0.3725, w: 0.26, h: 0.26 }] },
    { slotId: 'off-hand', boxes: [{ x: 0.72, y: 0.3725, w: 0.26, h: 0.26 }] },
    { slotId: 'ring', capacity: 2, boxes: [{ x: 0.04, y: 0.4725, w: 0.22, h: 0.09 }, { x: 0.74, y: 0.4725, w: 0.22, h: 0.09 }] },
  ],
}]);
const BODY_SLOTS = bodySlots(BODIES[0], SLOTS);
const item = (id: string, name: string, over: Partial<Item>): Item =>
  ({ id, name, modifiers: [], equipRequires: [], ...over });
const ITEMS: Item[] = [
  item('tonic', 'Healing Tonic', { uses: 1 }),
  item('wand', 'Ash Wand', { uses: 3, whenEmpty: { kind: 'stays' }, stackable: false, bound: true, slotRule: { mode: 'either', slotIds: ['hand', 'off-hand'] } }),
  item('sword', 'Greatsword', { stackable: false, slotRule: { mode: 'all', slotIds: ['hand', 'off-hand'] } }),
  item('ring', 'Silver Ring', { stackable: false, icon: 'none', slotRule: { mode: 'either', slotIds: ['ring'] } }),
];
/** A sample image at its size in pixels. */
const art = (width: number, height: number, fill: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${fill}"/></svg>`)}`;
const ART: Record<string, string> = { sword: art(360, 720, '#8a9bb0'), ring: art(240, 720, '#c9b458') };
const you = { kind: 'you' } as const;
const START: ItemInstance[] = [
  { id: 's', item: { kind: 'item', itemId: 'sword' }, where: you, quantity: 1, visibility: 'visible', equipped: { slotId: 'hand', order: 1 } },
  { id: 't', item: { kind: 'item', itemId: 'tonic' }, where: you, quantity: 5, visibility: 'visible' },
  { id: 'w', item: { kind: 'item', itemId: 'wand' }, where: you, quantity: 1, visibility: 'visible', state: { uses: 2 } },
  { id: 'r', item: { kind: 'item', itemId: 'ring' }, where: you, quantity: 1, visibility: 'visible', equipped: { slotId: 'ring', order: 2 } },
  { id: 'm', item: { kind: 'runtime', runtimeItemId: 'mitten' }, where: you, quantity: 1, visibility: 'visible' },
  { id: 'l', item: { kind: 'item', itemId: 'tonic' }, where: { kind: 'location', id: 'sample-room' }, quantity: 2, visibility: 'visible' },
];
const FOUND: RuntimeItem[] = [{ id: 'mitten', name: 'Wool Mitten', description: 'A thick gray mitten with a patched thumb.' }];
const BALANCES: BalanceRow[] = [
  { currencyId: 'crowns', name: 'Crowns', amount: '1 Gold, 5 Copper' },
  { currencyId: 'credits', name: 'Credits', amount: '40' },
];
const PRESENT = [{ id: 'courier', name: 'Courier' }, { id: 'archivist', name: 'Archivist' }];
const HERE = 'sample-room';
const STATUS_TABS = [
  { value: 'stats', icon: StatIcon, label: 'Stats' },
  { value: 'traits', icon: TraitIcon, label: 'Traits' },
  { value: 'effects', icon: EffectIcon, label: 'Effects' },
  { value: 'inventory', icon: ItemIcon, label: 'Inventory' },
  { value: 'location', icon: LocationIcon, label: 'Location' },
];

/** The side panel's tab strip at one width: every label, then the selected tab's, then icons alone. */
const Strip = ({ width }: { width: number }) => (
  <div style={{ width }} className="space-y-1">
    <Meta>{width}px</Meta>
    <Tabs value="inventory">
      <CollapsingTabsList aria-label="Status" value="inventory" tabs={STATUS_TABS} />
    </Tabs>
  </div>
);

/** The game panel's Inventory tab on sample Item Instances. Its buttons run the real Inventory module on local
 *  state, and Drop leaves Item Instances in the Here section. */
export function InventoryTabReference() {
  const [instances, setInstances] = useState(START);
  const [found, setFound] = useState(FOUND);
  // The Mitten's edits, newest last, each with the item before it.
  const [edits, setEdits] = useState<{ before: RuntimeItem; facts: ItemEditFacts }[]>([]);
  const [redos, setRedos] = useState(NO_ITEM_REDOS);
  const [busy, setBusy] = useState(false);
  const editingOf = ({ item: ref }: ItemInstance): ItemEditing | undefined => {
    const item = ref.kind === 'runtime' ? found.find((r) => r.id === ref.runtimeItemId) : undefined;
    if (!item) return undefined;
    const worn = instances.some((c) => c.equipped && c.item.kind === 'runtime' && c.item.runtimeItemId === item.id);
    const slotLocked = worn ? 'Locked while equipped by you' : null;
    const key = actionItemKey(ref);
    const commit = (edited: EditedItem | null, left: typeof redos) => {
      if (!edited) return;
      setFound([edited.item]);
      setEdits((now) => [...now, { before: item, facts: { kind: 'edit', item: { key, name: item.name }, ...edited.fields } }]);
      setRedos(left);
    };
    const redo = redos[key]?.at(-1);
    return {
      description: item.description ?? '', slotId: editedSlotOf(item, SLOTS), slots: SLOTS, disabled: busy, slotLocked,
      onSave: (edit) => commit(editRuntimeItem(item, edit, SLOTS), NO_ITEM_REDOS),
      redo: redo ? { locked: redo.slotIds ? slotLocked : null, onRedo: () => commit(setRuntimeItem(item, redo), { [key]: redos[key].slice(0, -1) }) } : null,
    };
  };
  const undoEdit = () => {
    const last = edits.at(-1);
    if (!last) return;
    setFound([last.before]);
    setEdits(edits.slice(0, -1));
    setRedos(withUndoneEdit(redos, last.facts));
  };
  const onOps = (ops: InventoryOp[]) => setInstances((now) => applyInventoryOps(now, ops, {
    world: { items: ITEMS, slots: SLOTS, bodies: BODIES }, source: 'panel', newId: randomUUID, runtimeItems: found,
    presence: { locationId: HERE, entityIds: new Set(PRESENT.map((e) => e.id)) },
  }).instances);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Inventory Tab</CardTitle>
        <CardDescription>
          Shows the Status panel&apos;s Inventory tab on sample items. <strong>Equip</strong>, <strong>Unequip</strong>, <strong>Use</strong>, <strong>Drop</strong> and <strong>Give</strong> act at once.
        </CardDescription>
        <Hint as="ul" className="list-disc space-y-1 pl-5">
          <li><strong>Equipped</strong> draws the figure, with a list beside it. The Greatsword takes both hands, so its icon shows in each, its image doesn&apos;t show, and the list gives it one row with both slot names.</li>
          <li>The Silver Ring&apos;s icon is set to None, so its tall image shows and keeps its shape in a wide box. Selecting beside it opens the Greatsword under it.</li>
          <li>Select a filled box or a list row&apos;s name for the item&apos;s full name, <strong>Use</strong> and <strong>Unequip</strong>. <strong>Unequip</strong> on the row acts at once. An empty box names its slot when you hover over it or select it.</li>
          <li>Equip the Ash Wand to see an icon from an item&apos;s name. Hover over its box to see the name.</li>
          <li><strong>Drop</strong> and <strong>Give</strong> on a stack ask how many.</li>
          <li><strong>Use</strong> spends one Healing Tonic or one Ash Wand use, and turns off at zero uses.</li>
          <li>The Ash Wand is Bound, so you can&apos;t drop or give it.</li>
          <li>The Wool Mitten is an item the story invented, so its popup has <strong>Edit</strong>. Give it a slot and equip it to see the slot lock. <strong>Undo Edit</strong> stands in for the tray, and adds <strong>Redo</strong> to the popup.</li>
          <li><strong>Money</strong> lists one row per kind of money, with Items as their largest pieces first.</li>
          <li><strong>Effects</strong> lists the Effects the player holds, with the time left.</li>
          <li><strong>Give</strong> lists the entities in the scene first, then the rest at the location.</li>
          <li>A card named for the location lists the visible items there, each with <strong>Pick Up</strong>.</li>
        </Hint>
      </CardHeader>
      <CardContent className="flex flex-wrap items-start gap-6">
        <div className="h-[36rem] w-full max-w-[19rem] space-y-2">
          <div className="flex items-center gap-2">
            <Checkbox id="inventory-busy" checked={busy} onCheckedChange={(v) => setBusy(v === true)} />
            <Label htmlFor="inventory-busy">Turn Running</Label>
            <Button variant="outline" size="sm" className="ml-auto" disabled={busy || !edits.length} onClick={undoEdit}>Undo Edit</Button>
          </div>
          <InventoryTab
            ownerName="Kate"
            instances={instances.filter((c) => c.where.kind === 'you')}
            lying={instances.filter((c) => c.where.kind === 'location')}
            items={ITEMS}
            runtimeItems={found}
            editingOf={editingOf}
            balances={BALANCES}
            body={BODIES[0]}
            slots={BODY_SLOTS}
            worldSlots={SLOTS}
            imageOf={(instance) => (instance.item.kind === 'item' ? ART[instance.item.itemId] : undefined)}
            present={PRESENT}
            locationId={HERE}
            locationName="Sample Room"
            disabled={busy}
            resolveText={(text) => text}
            onOps={onOps}
          />
        </div>
        <div className="space-y-4">
          <Strip width={420} />
          <Strip width={300} />
        </div>
      </CardContent>
    </Card>
  );
}
