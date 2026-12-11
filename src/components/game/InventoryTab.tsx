import { useTranslation } from 'react-i18next';
import { forwardRef, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Gift, Shirt, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CompactSelectionRow } from '@/components/ui/compact-selection-row';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tip } from '@/components/ui/tooltip';
import { Meta } from '@/components/ui/typography';
import { useDevRoute } from '@/lib/devRouter';
import type { BodySlot } from '@/lib/bodies';
import { fillBoxes } from '@/lib/bodyLayout';
import { instanceWorthFacts, type BalanceRow } from '@/lib/currency';
import { instanceItemIcon } from '@/lib/itemIcons';
import type { Picture } from '@/lib/layeredImages';
import { byEquipOrder, instanceDescription, instanceName, instanceFacts, instanceState, itemUsable, occupiedSlots, ruleGaps, slotRuleOf, usesLeft, usesLine, wholeCount } from '@/lib/items';
import type { InventoryOp } from '@/lib/inventory';
import type { Body, Currency, Item, ItemInstance, ItemInstanceWhere, RuntimeItem, Slot, SlotRule } from '@/types';
import { ItemModal, type ItemEditing } from '../modals/ItemModal';
import { EquippedSection } from './EquippedSection';
import { BodySourceLine } from './modifiers/SourceLines';
import type { BodySourceView } from './modifiers/types';
import { boundTip, ItemRow } from './ItemRow';
import { PanelOwnerCard, PanelSubheader } from './PanelOwnerCard';

export interface InventoryTabProps {
  /** The played Persona's name for the card header. Null under None, where the header reads You. */
  ownerName: string | null;
  /** The played Persona's Item Instances. */
  instances: readonly ItemInstance[];
  /** The Item Instances lying at the player's location. Hidden ones are filtered out here. */
  lying: readonly ItemInstance[];
  items: readonly Item[];
  /** What the items are priced in. Absent ⇒ none. */
  currencies?: readonly Currency[];
  /** The played Persona's money, one row per tracked Currency. Absent ⇒ none. */
  balances?: readonly BalanceRow[];
  /** The runtime items the Inventory pass made. Absent ⇒ none. */
  runtimeItems?: readonly RuntimeItem[];
  /** The played Persona's Body in force. Absent = no Body. */
  body?: Body;
  /** The played Persona's Body slots, in entry order. Empty = no Body. */
  slots: readonly BodySlot[];
  /** Every slot of the world, so an item's icon never changes with the Body. */
  worldSlots: readonly Slot[];
  /** The In Scene entities Give can pick, each under its label (Q59). */
  present: readonly { id: string; name: string }[];
  locationId: string | null | undefined;
  /** The current location's name for the Here card's header. Null or absent reads Here. */
  locationName?: string | null;
  /** Off while a turn runs (Q61) and on a past page. */
  disabled: boolean;
  resolveText: (text: string) => string;
  /** The image an Item Instance shows now, through its item's rules (Q113). Absent = no thumbnails. */
  imageOf?: (instance: ItemInstance) => Picture | undefined;
  onOps: (ops: InventoryOp[]) => void;
  /** The selected entity's card, between the player's and the location's. */
  entityCard?: ReactNode;
  /** What set the Body in force. Absent shows no line. */
  bodySource?: BodySourceView;
  /** The popup's edit form for an Item Instance, undefined for an authored item. Absent = no item is edited. */
  editingOf?: (instance: ItemInstance) => ItemEditing | undefined;
}

const YOU: ItemInstanceWhere = { kind: 'you' };

/** One small labeled icon button on an item row. */
const ItemRowButton = forwardRef<HTMLButtonElement, ComponentProps<typeof Button> & { label: string; icon: typeof Shirt }>(
  ({ label, icon: Icon, ...rest }, ref) => (
    <Tip tip={label}>
      <Button ref={ref} variant="ghost" size="xs" className="h-7 w-7 shrink-0 p-0" aria-label={label} {...rest}>
        <Icon className="h-4 w-4" aria-hidden />
      </Button>
    </Tip>
  ),
);
ItemRowButton.displayName = 'ItemRowButton';

/** The count a typed quantity means: a whole number from 1 to `max`, 1 for a blank field. */
const countOf = (text: string, max: number) => Math.min(max, Math.max(1, wholeCount(text) ?? 1));

/** A count field with an All choice, for Drop, Pick Up, Delete and Give on a stack (Q92). */
function CountField({ max, text, onChange }: { max: number; text: string; onChange: (text: string) => void }) {
  const { t } = useTranslation('play');
  return (
    <div className="flex items-center gap-2">
      <Input
        type="number"
        min={1}
        max={max}
        value={text}
        aria-label={t(($) => $.play.inventory.quantity)}
        className="h-8 w-20"
        onChange={(e) => onChange(e.target.value)}
      />
      <Button variant="outline" size="xs" onClick={() => onChange(String(max))} aria-pressed={countOf(text, max) === max}>{t(($) => $.play.inventory.all)}</Button>
      <Meta>{t(($) => $.play.inventory.ofMax, { max })}</Meta>
    </div>
  );
}

/** A count popover's state. It opens on a count of 1 and closes once its button turns off (Q61). */
function useCountPopover(disabled: boolean) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('1');
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) setText('1');
  };
  return { open, onOpenChange, close: () => setOpen(false), text, setText };
}

/** Drop, Pick Up or Delete: at once for one Item Instance, through a count for a stack. */
function MoveButton({ verb, icon, instance, name, disabled, onMove }: {
  verb: 'drop' | 'pickUp' | 'delete'; icon: typeof Shirt; instance: ItemInstance; name: string; disabled: boolean; onMove: (quantity: number) => void;
}) {
  const { t } = useTranslation('play');
  const { open, onOpenChange, close, text, setText } = useCountPopover(disabled);
  const label = {
    drop: () => t(($) => $.play.inventory.dropItem, { name }),
    pickUp: () => t(($) => $.play.inventory.pickUpItem, { name }),
    delete: () => t(($) => $.play.inventory.deleteItem, { name }),
  }[verb]();
  const confirm = { drop: () => t(($) => $.play.inventory.drop), pickUp: () => t(($) => $.play.inventory.pickUp), delete: () => t(($) => $.play.inventory.delete) }[verb]();
  if (instance.quantity === 1) return <ItemRowButton label={label} icon={icon} disabled={disabled} onClick={() => onMove(1)} />;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <ItemRowButton label={label} icon={icon} disabled={disabled} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-3 p-3">
        <p className="text-label font-medium">{label}</p>
        <CountField max={instance.quantity} text={text} onChange={setText} />
        <div className="flex justify-end">
          <Button size="xs" onClick={() => { onMove(countOf(text, instance.quantity)); close(); }}>{confirm}</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Give: pick an In Scene entity by its label, and a count for a stack. */
function GiveButton({ instance, name, present, disabled, onGive }: {
  instance: ItemInstance; name: string; present: InventoryTabProps['present']; disabled: boolean;
  onGive: (entityId: string, quantity: number) => void;
}) {
  const { t } = useTranslation('play');
  const { open, onOpenChange, close, text, setText } = useCountPopover(disabled);
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild pressOpen={instance.quantity === 1}>
        <ItemRowButton label={t(($) => $.play.inventory.giveItem, { name })} icon={Gift} disabled={disabled} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-2 p-3">
        <p className="text-label font-medium">{t(($) => $.play.inventory.giveItem, { name })}</p>
        {instance.quantity > 1 && <CountField max={instance.quantity} text={text} onChange={setText} />}
        {present.length === 0 ? (
          <Meta as="p" role="status">{t(($) => $.play.inventory.noEntities)}</Meta>
        ) : (
          <div role="list" aria-label={t(($) => $.play.inventory.giveTo)}>
            {present.map((entity) => (
              <CompactSelectionRow key={entity.id} onClick={() => { onGive(entity.id, countOf(text, instance.quantity)); close(); }}>
                {entity.name}
              </CompactSelectionRow>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Use, for an item with Uses, After Use effects or a When Used script, or a runtime item (Q20, Q56). Off at
 *  zero uses. */
function UseButton({ instance, item, name, disabled, onOps }: {
  instance: ItemInstance; item: Item | undefined; name: string; disabled: boolean; onOps: InventoryTabProps['onOps'];
}) {
  const { t } = useTranslation('play');
  if (instance.item.kind === 'item' && (!item || !itemUsable(item))) return null;
  const spent = usesLeft(instance, item) === 0;
  return (
    <ItemRowButton
      label={spent ? t(($) => $.play.inventory.useSpent, { name }) : t(($) => $.play.inventory.useItem, { name })} icon={Sparkles} disabled={disabled || spent}
      onClick={() => onOps([{ kind: 'use', instanceId: instance.id }])}
    />
  );
}

/** Equip: at once with no choice of slot, through a list of the slots when Either of leaves two or more (Q37). */
function EquipButton({ instance, rule, name, slots, disabled, resolveText, onOps }: {
  instance: ItemInstance; rule: SlotRule | undefined; name: string; slots: readonly BodySlot[]; disabled: boolean;
  resolveText: (text: string) => string; onOps: InventoryTabProps['onOps'];
}) {
  const { t } = useTranslation('play');
  const [open, setOpen] = useState(false);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  if (instance.equipped || !rule || ruleGaps(rule, (slotId) => slots.some((s) => s.slot.id === slotId)).length) return null;
  const choices = rule.mode === 'either' ? rule.slotIds.flatMap((slotId) => slots.filter((s) => s.slot.id === slotId)) : [];
  const label = t(($) => $.play.inventory.equipItem, { name });
  if (choices.length < 2) {
    return <ItemRowButton label={label} icon={Shirt} disabled={disabled} onClick={() => onOps([{ kind: 'equip', instanceId: instance.id }])} />;
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild pressOpen>
        <ItemRowButton label={label} icon={Shirt} disabled={disabled} />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-2 p-3">
        <p className="text-label font-medium">{label}</p>
        <div role="list" aria-label={t(($) => $.play.inventory.equipIn)}>
          {choices.map(({ slot }) => (
            <CompactSelectionRow key={slot.id} onClick={() => { onOps([{ kind: 'equip', instanceId: instance.id, slotId: slot.id }]); setOpen(false); }}>
              {resolveText(slot.name)}
            </CompactSelectionRow>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** The game panel's Inventory tab: the played Persona's figure with their equipped items, then carried items,
 *  then a card for what lies at the location. */
export function InventoryTab({
  ownerName, instances, lying, items, currencies = [], balances = [], runtimeItems = [], body, slots, worldSlots, present, locationId, locationName, disabled, resolveText, imageOf, onOps, entityCard, bodySource, editingOf,
}: InventoryTabProps) {
  const { t } = useTranslation('play');
  const byId = new Map(items.map((item) => [item.id, item]));
  const runtimeById = new Map(runtimeItems.map((item) => [item.id, item]));
  // Hidden Item Instances never show in the panel (story 79).
  const shown = instances.filter((c) => c.visibility === 'visible');
  const itemOf = (instance: ItemInstance) => (instance.item.kind === 'item' ? byId.get(instance.item.itemId) : undefined);
  const ruleOf = (instance: ItemInstance) => ({ slotRule: slotRuleOf(instance.item, items, runtimeItems) });
  // An unidentified instance goes by its unidentified face (Q17).
  const nameOf = (instance: ItemInstance) => instanceName(instance, items, runtimeItems, resolveText);
  const shownIconOf = (instance: ItemInstance) => {
    return instanceItemIcon(instance, { icon: itemOf(instance)?.icon, ...ruleOf(instance) }, { name: nameOf(instance), slots: worldSlots, readText: resolveText, image: imageOf?.(instance) });
  };
  const occupies = (c: ItemInstance, slotId: string) => occupiedSlots(c, ruleOf(c)).includes(slotId);
  const equipped = shown.filter((c) => slots.some((s) => occupies(c, s.slot.id))).sort(byEquipOrder);
  // An entry whose slot is gone draws nothing.
  const entries = body?.entries.filter((e) => e.boxes.length > 0 && slots.some((s) => s.slot.id === e.slotId)) ?? [];
  const inBoxes = fillBoxes(entries, (slotId) => equipped.filter((c) => occupies(c, slotId)));
  const boxed = new Set([...inBoxes.values()].map((c) => c.id));
  // An instance with no box to draw in shows as carried, so it never hides (Q35).
  const carried = shown.filter((c) => !boxed.has(c.id));
  const lyingHere = lying.filter((c) => c.visibility === 'visible');
  const here: ItemInstanceWhere | null = locationId ? { kind: 'location', id: locationId } : null;
  const [viewingId, setViewingId] = useState<string | null>(null);
  const devRoute = useDevRoute();
  const firstShown = shown[0]?.id;
  useEffect(() => {
    if (import.meta.env.DEV && devRoute?.modal === 'item' && firstShown) setViewingId(firstShown);
  }, [devRoute?.modal, firstShown]);
  // An instance that left the panel closes its popup.
  const viewing = [...shown, ...lyingHere].find((c) => c.id === viewingId);
  const factsOf = (instance: ItemInstance) => {
    const item = itemOf(instance);
    return [...instanceFacts(instance, item), ...instanceWorthFacts(instance, item, currencies, resolveText, items), ...(item?.bound ? [boundTip()] : [])];
  };

  /** `slotLine` replaces the row's second line. */
  const row = (instance: ItemInstance, actions: ReactNode, { slotLine, wrapName }: { slotLine?: string; wrapName?: boolean } = {}) => {
    const item = itemOf(instance);
    return (
      <ItemRow
        key={instance.id}
        name={nameOf(instance)}
        shown={shownIconOf(instance)}
        state={instanceState(instance)}
        quantity={instance.quantity}
        bound={item?.bound}
        line={slotLine ?? (instance.item.kind === 'runtime' ? runtimeById.get(instance.item.runtimeItemId)?.description : usesLine(instance, item))}
        wrapName={wrapName}
        onOpen={() => setViewingId(instance.id)}
        actions={actions}
      />
    );
  };

  const slotNameOf = (slotId: string) => resolveText(slots.find((s) => s.slot.id === slotId)?.slot.name ?? '');
  const equippedActions = (instance: ItemInstance) => (
    <div className="flex shrink-0 items-center">
      <UseButton instance={instance} item={itemOf(instance)} name={nameOf(instance)} disabled={disabled} onOps={onOps} />
      <ItemRowButton
        label={t(($) => $.play.inventory.unequipItem, { name: nameOf(instance) })} icon={Undo2} disabled={disabled}
        onClick={() => onOps([{ kind: 'unequip', instanceId: instance.id }])}
      />
    </div>
  );

  return (
    <ScrollArea className="h-[calc(100%-1rem)]">
      <PanelOwnerCard
        role="region" aria-label={ownerName === null ? t(($) => $.play.inventory.yourLabel) : t(($) => $.play.inventory.ownerLabel, { name: ownerName })}
        name={ownerName ?? t(($) => $.play.you)} entity you={ownerName !== null}
      >
        {body && bodySource && <BodySourceLine view={bodySource} />}
        {body && entries.length > 0 && (
          <EquippedSection
            body={{ ...body, entries }}
            boxes={inBoxes}
            listed={equipped.filter((c) => boxed.has(c.id))}
            slotName={slotNameOf}
            nameOf={nameOf}
            shownIconOf={shownIconOf}
            listRow={(instance) => row(instance, equippedActions(instance), { slotLine: occupiedSlots(instance, ruleOf(instance)).map(slotNameOf).filter(Boolean).join(', ') })}
            popoverRow={(instance) => row(instance, equippedActions(instance), { wrapName: true })}
          />
        )}
        {balances.length > 0 && (
          <>
            <PanelSubheader>{t(($) => $.play.inventory.money)}</PanelSubheader>
            <ul aria-label={t(($) => $.play.inventory.money)}>
              {balances.map((balance) => (
                <li key={balance.currencyId} className="flex min-h-9 items-center gap-2 rounded-md px-2 py-1">
                  <p className="min-w-0 flex-1 truncate text-label">{resolveText(balance.name)}</p>
                  <Meta className="shrink-0">{resolveText(balance.amount)}</Meta>
                </li>
              ))}
            </ul>
          </>
        )}
        <PanelSubheader>{t(($) => $.play.inventory.carried)}</PanelSubheader>
        {carried.length === 0 ? (
          <p role="status" className="px-2 py-2 text-label text-muted-foreground">{t(($) => $.play.inventory.carryNothing)}</p>
        ) : (
          <ul>
            {carried.map((instance) => {
              const item = itemOf(instance);
              const name = nameOf(instance);
              const bound = !!item?.bound;
              return row(instance, (
                <div className="flex shrink-0 items-center">
                  <UseButton instance={instance} item={item} name={name} disabled={disabled} onOps={onOps} />
                  {instance.equipped && (
                    <ItemRowButton
                      label={t(($) => $.play.inventory.unequipItem, { name })} icon={Undo2} disabled={disabled}
                      onClick={() => onOps([{ kind: 'unequip', instanceId: instance.id }])}
                    />
                  )}
                  <EquipButton instance={instance} rule={ruleOf(instance).slotRule} name={name} slots={slots} disabled={disabled} resolveText={resolveText} onOps={onOps} />
                  {bound ? (
                    <>
                      <ItemRowButton label={t(($) => $.play.inventory.dropBound, { name })} icon={ArrowDownToLine} disabled />
                      <ItemRowButton label={t(($) => $.play.inventory.giveBound, { name })} icon={Gift} disabled />
                    </>
                  ) : (
                    <>
                      <MoveButton
                        verb="drop" icon={ArrowDownToLine} instance={instance} name={name} disabled={disabled || !here}
                        onMove={(quantity) => here && onOps([{ kind: 'transfer', instanceId: instance.id, to: here, quantity }])}
                      />
                      <GiveButton
                        instance={instance} name={name} present={present} disabled={disabled}
                        onGive={(id, quantity) => onOps([{ kind: 'transfer', instanceId: instance.id, to: { kind: 'entity', id }, quantity }])}
                      />
                    </>
                  )}
                </div>
              ));
            })}
          </ul>
        )}
      </PanelOwnerCard>
      {entityCard}
      {/* A location is not an owner (Q69), so what lies here gets its own card. */}
      <PanelOwnerCard role="region" aria-label={t(($) => $.play.inventory.here)} name={locationName || t(($) => $.play.inventory.here)} className="mt-2">
        {lyingHere.length === 0 ? (
          <p role="status" className="px-2 py-2 text-label text-muted-foreground">{t(($) => $.play.inventory.nothingHere)}</p>
        ) : (
          <ul aria-label={t(($) => $.play.inventory.lyingHere)}>
            {lyingHere.map((instance) => row(instance, (
              <div className="flex shrink-0 items-center">
                <MoveButton
                  verb="pickUp" icon={ArrowUpFromLine} instance={instance} name={nameOf(instance)} disabled={disabled}
                  onMove={(quantity) => onOps([{ kind: 'transfer', instanceId: instance.id, to: YOU, quantity }])}
                />
                <MoveButton
                  verb="delete" icon={Trash2} instance={instance} name={nameOf(instance)} disabled={disabled}
                  onMove={(quantity) => onOps([{ kind: 'lose', instanceId: instance.id, quantity }])}
                />
              </div>
            )))}
          </ul>
        )}
      </PanelOwnerCard>
      {viewing && (
        <ItemModal
          id={viewing.id}
          name={nameOf(viewing)}
          icon={shownIconOf(viewing)}
          image={imageOf?.(viewing)}
          description={instanceDescription(viewing, items, runtimeItems, resolveText)}
          facts={factsOf(viewing)}
          editing={editingOf?.(viewing)}
          isOpen
          onOpenChange={(open) => { if (!open) setViewingId(null); }}
        />
      )}
    </ScrollArea>
  );
}
