import { useEffect, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { PanelTabContent, PanelTabs } from '@/components/ui/panel-tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { InfoLabel } from '@/components/editor/InfoLabel';
import { HintInfo } from '@/components/SettingsRows';
import { Hint } from '@/components/ui/typography';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import PlaceholderField, { PlaceholderNameField } from '@/components/prompt/PlaceholderField';
import { WorldInput } from '@/components/editor/WorldField';
import { SplitNameField, SplitNameRow } from '@/components/editor/SplitNameRow';
import { HelpButton } from '@/components/HelpButton';
import { useItemRuleHost } from '@/components/editor/ImageRuleCog';
import { EntityDescriptionFields, EntityImageWidget } from './EntityFields';
import { ItemModifiersField } from './ItemModifiersField';
import { ItemIconField } from './ItemIconField';
import { ItemRequirementsField } from './ItemRequirementsField';
import { ItemSlotRuleField } from './ItemSlotRuleField';
import { ItemScripts } from './ItemScripts';
import { ImageGallery, ImageTags } from './ImageTagsField';
import ScopedPlaceholdersSection from './ScopedPlaceholdersSection';
import { focusOn } from '@/lib/formaquestion/helpFocus';
import { useCodeUseReveal } from '@/lib/codeUseReveal';
import { useEditingDraft } from '@/lib/useEditingDraft';
import { useEditorMode } from '@/lib/editorMode';
import { fieldFrame } from '@/lib/historyField';
import { cn } from '@/lib/utils';
import { WHEN_EMPTY_LABEL, itemStackable, whenEmptyOf, wholeCount } from '@/lib/items';
import { labelPlaceholders } from '@/lib/placementLetters';
import { itemFields, currencyOf } from '@/lib/currency';
import { itemsInTabOrder } from '@/lib/itemGroupTree';
import ItemValueFields from './ItemValueFields';
import { itemPanelTabsFor, itemTabForField, type ItemPanelTab } from '@/views/itemPanelTabs';
import type { FocusFieldHint, Item, ItemWhenEmpty } from '@/types';
import { useRenameField } from '@/lib/useCodeRename';
import { statCodeName } from '@/lib/statCodeNames';

const whenEmptyKinds: readonly ItemWhenEmpty['kind'][] = ['stays', 'gone', 'becomes', 'changesState'];
const isWhenEmptyKind = (value: string): value is ItemWhenEmpty['kind'] => (whenEmptyKinds as readonly string[]).includes(value);

/** The ⓘ body beside State. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const itemStateInfo = (): string => i18n.t(($) => $.editor.itemManager.itemStateInfo);

/** The ⓘ body beside Bound. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const itemBoundInfo = (): string => i18n.t(($) => $.editor.itemManager.itemBoundInfo);

// eslint-disable-next-line no-restricted-syntax -- a Select value id, not text
const NO_CURRENCY = 'none';

/** An item field's history frame. */
const itemFrame = (field: keyof Item) => fieldFrame(field);

/** One switch with its label, and an optional ⓘ, and an optional help line inline after it. */
const CheckRow = ({ id, field, label, info, checked, disabled, onChange, children }: {
  id: string;
  field: keyof Item;
  label: string;
  info?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  children?: ReactNode;
}) => (
  <div className="space-y-1" {...itemFrame(field)}>
    <div className="flex flex-wrap items-center gap-x-2">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(c) => onChange(!!c)} />
      <Label htmlFor={id}>{label}</Label>
      {info && <HintInfo field={label}>{info}</HintInfo>}
      {children}
    </div>
  </div>
);

/** The item fields beyond its descriptions: value, stacking, uses, the lock, and equipping. */
const ItemPropertiesFields = ({ item, apply }: { item: Item; apply: (patch: Partial<Item>) => void }) => {
  const { t } = useTranslation('editor');
  const currencies = useAuthoredWorld('currencies');
  const placeholders = useDerivedWorld('allPlaceholders');
  const items = useAuthoredWorld('items');
  const itemGroups = useAuthoredWorld('itemGroups');
  const label = (name: string) => labelPlaceholders(name, placeholders);
  const multiUse = (item.uses ?? 1) > 1;
  const empty = item.uses === undefined ? undefined : whenEmptyOf(item);
  const others = itemsInTabOrder(itemGroups, items).filter((i) => i.id !== item.id);
  const pickEmpty = (kind: ItemWhenEmpty['kind']) => apply({
    whenEmpty: kind === 'becomes' ? { kind, itemId: empty?.kind === 'becomes' ? empty.itemId : others[0]?.id ?? '' }
      : kind === 'changesState' ? { kind, state: empty?.kind === 'changesState' ? empty.state : '' }
        : { kind },
  });
  const id = (field: string) => `item-${field}-${item.id}`;
  const currency = currencyOf(item, currencies);
  // A blank Value splits as zero; a Value with no Breakdown keeps the single plain field.
  const itemSplit = currency ? itemFields(item.value ?? 0, currency, items) : null;

  return (
    <div className="space-y-5">
      <div className="space-y-2" {...itemFrame('value')}>
        <Label htmlFor={id('value')}>{t(($) => $.editor.itemManager.value)}</Label>
        {!currencies.length && <Hint><Trans t={t} i18nKey={($) => $.editor.itemManager.addCurrenciesIn} components={{ b: <b /> }} /></Hint>}
        <div className="flex flex-wrap items-center gap-2">
          {itemSplit ? (
            <ItemValueFields key={itemSplit.map((row) => `${row.itemId}:${row.worth}`).join()} id={id('value')} fields={itemSplit} hasValue={item.value !== undefined} label={label} onChange={(value) => apply({ value })} />
          ) : (
            <WorldInput
              id={id('value')}
              type="number"
              className="w-32"
              value={item.value ?? ''}
              onChange={(e) => {
                const value = Number(e.target.value);
                if (e.target.value.trim() === '') apply({ value: undefined });
                else if (Number.isFinite(value)) apply({ value });
              }}
            />
          )}
          <Select
            value={currencyOf(item, currencies)?.id ?? NO_CURRENCY}
            onValueChange={(picked) => apply({ currencyId: picked === NO_CURRENCY ? undefined : picked })}
          >
            <SelectTrigger className="w-48" aria-label={t(($) => $.editor.itemManager.currency)} {...fieldFrame('currencyId')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_CURRENCY}>{t(($) => $.editor.itemManager.noCurrency)}</SelectItem>
              {currencies.map((currency) => <SelectItem key={currency.id} value={currency.id}>{label(currency.name)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <CheckRow
        id={id('stackable')}
        field="stackable"
        label={t(($) => $.editor.itemManager.stackable)}
        checked={itemStackable(item)}
        disabled={multiUse}
        onChange={(stackable) => apply({ stackable })}
      >
        {/* Both lines share one cell, so the fields below keep their place. */}
        <div className="grid">
          <Hint className={cn('col-start-1 row-start-1', multiUse && 'invisible')}>{t(($) => $.editor.itemManager.stackableHint)}</Hint>
          <Hint className={cn('col-start-1 row-start-1', !multiUse && 'invisible')}>{t(($) => $.editor.itemManager.stackableOffHint)}</Hint>
        </div>
      </CheckRow>
      <div className="space-y-2" {...itemFrame('uses')}>
        <Label htmlFor={id('uses')}>{t(($) => $.editor.itemManager.uses)}</Label>
        <WorldInput
          id={id('uses')}
          type="number"
          min={1}
          className="w-32"
          placeholder={t(($) => $.editor.itemManager.unlimited)}
          value={item.uses ?? ''}
          onChange={(e) => {
            const typed = wholeCount(e.target.value);
            if (typed === undefined) return apply({ uses: undefined, whenEmpty: undefined });
            const uses = Math.max(1, typed);
            // Uses 2+ turn stacking off; When Empty starts as Gone (Q26).
            apply({ uses, ...(uses > 1 && { stackable: false }), ...(!item.whenEmpty && { whenEmpty: { kind: 'gone' } }) });
          }}
        />
      </div>
      <div className="space-y-2" {...itemFrame('state')}>
        <InfoLabel htmlFor={id('state')} field={t(($) => $.editor.itemManager.state)} info={itemStateInfo()} />
        <WorldInput
          id={id('state')}
          className="w-48"
          value={item.state ?? ''}
          onChange={(e) => apply({ state: e.target.value || undefined })}
        />
      </div>
      {empty && (
        <div className="space-y-2" {...fieldFrame('whenEmpty')}>
          <Label id={id('when-empty-label')}>{t(($) => $.editor.itemManager.whenEmpty)}</Label>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={empty.kind} onValueChange={(kind) => { if (isWhenEmptyKind(kind)) pickEmpty(kind); }}>
              <SelectTrigger className="w-48" aria-labelledby={id('when-empty-label')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {whenEmptyKinds.map((kind) => (
                  <SelectItem key={kind} value={kind} disabled={kind === 'becomes' && !others.length}>{WHEN_EMPTY_LABEL[kind]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {empty.kind === 'becomes' && (
              <Select value={empty.itemId || undefined} onValueChange={(itemId) => apply({ whenEmpty: { kind: 'becomes', itemId } })}>
                <SelectTrigger className="w-48" aria-label={t(($) => $.editor.itemManager.becomesItem)}>
                  <SelectValue placeholder={t(($) => $.editor.itemManager.selectItem)} />
                </SelectTrigger>
                <SelectContent>
                  {others.map((i) => <SelectItem key={i.id} value={i.id}>{label(i.name) || t(($) => $.editor.itemManager.unnamedItem)}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            {empty.kind === 'changesState' && (
              <WorldInput
                aria-label={t(($) => $.editor.itemManager.newState)}
                className="w-40"
                placeholder={t(($) => $.editor.itemManager.newStatePlaceholder)}
                value={empty.state}
                onChange={(e) => apply({ whenEmpty: { kind: 'changesState', state: e.target.value } })}
              />
            )}
          </div>
        </div>
      )}

      <CheckRow
        id={id('bound')}
        field="bound"
        label={t(($) => $.editor.itemManager.bound)}
        info={itemBoundInfo()}
        checked={!!item.bound}
        onChange={(bound) => apply({ bound: bound || undefined })}
      />

      <ItemSlotRuleField item={item} apply={apply} />
    </div>
  );
};

/**
 * Right-panel editor for one item: Profile, Descriptions, Properties, Effects and, in Advanced mode, its own
 * Placeholders. The panel remounts per item, so the tab and the open placeholder arrive as props.
 */
const ItemManager = ({ item, tab, onTabChange, placeholderId, onPlaceholderIdChange, onOpenWorldPlaceholder, onOpenEffects, onOpenSkills, focusField }: {
  item: Item;
  tab: ItemPanelTab;
  onTabChange: (tab: ItemPanelTab) => void;
  placeholderId: string | null;
  onPlaceholderIdChange: (id: string | null) => void;
  onOpenWorldPlaceholder: (id: string) => void;
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab, for the Add menu's line with no Skills. */
  onOpenSkills?: () => void;
  /** The search target the find bar just navigated to; its field's tab opens. */
  focusField?: FocusFieldHint | null;
}) => {
  const { t } = useTranslation('editor');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { updateItem } = useWorldActions();
  const { advanced } = useEditorMode();
  const { draft, apply, setField } = useEditingDraft<Item>(item, updateItem);
  const ruleHost = useItemRuleHost(item.id);
  const groupProps = { value: draft, onChange: setField, placeholders, ownerId: item.id };
  const items = useAuthoredWorld('items');
  const rename = useRenameField({
    root: 'items', value: draft.name, siblings: items, ownId: item.id, codeNameOf: (name) => statCodeName(name, placeholders),
  });

  // Before the reveal, which is a timer behind this render: the field it looks for has to be mounting by then.
  // A key no tab claims leaves the panel where the author put it.
  useEffect(() => {
    const owning = focusField ? itemTabForField(focusField.fieldKey) : null;
    if (owning) onTabChange(owning);
  }, [focusField, onTabChange]);

  // A Find All Uses row bound for one of this item's scripts shows it on the Scripts tab.
  const reveal = useCodeUseReveal(item.id, null, 'item');
  useEffect(() => {
    if (reveal) onTabChange('scripts');
  }, [reveal, onTabChange]);

  return (
    <PanelTabs
      tabs={itemPanelTabsFor(advanced)}
      value={tab}
      onValueChange={onTabChange}
      stripLabel={t(($) => $.editor.itemManager.itemFields)}
      surfaceTabs="worldEditorItem"
      focus={focusOn('item', item, placeholders)}
    >
      <PanelTabContent value="profile">
        <EntityImageWidget {...groupProps} ruleHost={ruleHost} imageId={`item-image-${item.id}`} linked>
          <div className="grid gap-4 sm:grid-cols-[18rem_minmax(0,1fr)] md:grid-cols-1 xl:grid-cols-[18rem_minmax(0,1fr)]">
            <ImageGallery />
            <div className="space-y-4">
              <SplitNameRow
                name={(
                  <SplitNameField historyField="name" label={t(($) => $.editor.itemManager.name)}>
                    <PlaceholderNameField
                      value={draft.name}
                      onChange={(v) => setField('name', v)}
                      placeholders={placeholders}
                      ownerId={item.id}
                      ariaLabel={t(($) => $.editor.itemManager.name)}
                      {...rename}
                    />
                  </SplitNameField>
                )}
                partner={(
                  <SplitNameField historyField="unidentifiedName" label={t(($) => $.editor.itemManager.unidentifiedName)} helpTopicId="worldEditor.unidentifiedName">
                    <PlaceholderNameField
                      value={draft.unidentifiedName ?? ''}
                      onChange={(v) => setField('unidentifiedName', v || undefined)}
                      placeholders={placeholders}
                      ownerId={item.id}
                      ariaLabel={t(($) => $.editor.itemManager.unidentifiedName)}
                    />
                  </SplitNameField>
                )}
              />
              <ItemIconField item={draft} apply={apply} />
              <ImageTags />
            </div>
          </div>
        </EntityImageWidget>
      </PanelTabContent>

      <PanelTabContent value="descriptions">
        <EntityDescriptionFields
          {...groupProps}
          afterPlayer={(
            <PlaceholderField
              label={t(($) => $.editor.itemManager.unidentifiedDescription)}
              ariaLabel={t(($) => $.editor.itemManager.unidentifiedDescription)}
              historyField="unidentifiedDescription"
              labelAside={<HelpButton topicId="worldEditor.unidentifiedDescription" className="h-6 w-6" />}
              value={draft.unidentifiedDescription ?? ''}
              onChange={(v) => setField('unidentifiedDescription', v || undefined)}
              placeholders={placeholders}
              ownerId={item.id}
              ownerName={draft.name}
              resizable
            />
          )}
        />
      </PanelTabContent>

      <PanelTabContent value="properties">
        <ItemPropertiesFields item={draft} apply={apply} />
      </PanelTabContent>

      <PanelTabContent value="effects">
        <ItemModifiersField item={draft} apply={apply} onOpenEffects={onOpenEffects} onOpenSkills={onOpenSkills} />
      </PanelTabContent>

      <PanelTabContent value="requirements">
        <ItemRequirementsField item={draft} apply={apply} />
      </PanelTabContent>

      {advanced && (
        <PanelTabContent value="scripts">
          <ItemScripts
            item={draft} ownerName={labelPlaceholders(draft.name, placeholders)} reveal={reveal}
            // eslint-disable-next-line i18next/no-literal-string -- an Item field key, not text
            onChange={(scripts) => setField('scripts', scripts)}
          />
        </PanelTabContent>
      )}

      {advanced && (
        <PanelTabContent value="placeholders" fill>
          <ScopedPlaceholdersSection
            kind="item"
            ownerId={item.id}
            selectedId={placeholderId}
            onSelect={onPlaceholderIdChange}
            onOpenWorldPlaceholder={onOpenWorldPlaceholder}
          />
        </PanelTabContent>
      )}
    </PanelTabs>
  );
};

export default ItemManager;
