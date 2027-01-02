import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, X } from 'lucide-react';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { itemsInTabOrder } from '@/lib/itemGroupTree';
import { Button } from '@/components/ui/button';
import { EditorRow, EditorRowList } from '@/components/EditorRow';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { HintInfo } from '@/components/SettingsRows';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { WorldInput } from '@/components/editor/WorldField';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useCardCollapse } from '@/lib/cardCollapse';
import { useHelpFocus } from '@/lib/formaquestion/helpFocus';
import { EQUIPMENT_FOCUS } from '@/lib/formaquestion/sharedFocus';
import { currencyStatGroups, type CurrencyStatGroup } from '@/lib/currency/statGroups';
import { currencyUsedBy } from '@/lib/currencyDeletes';
import { clearCurrencyReveal, useCurrencyReveal } from '@/lib/currencyReveal';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { dragStyle, droppedMove } from '@/lib/sortableDrag';
import { useLanding } from '@/lib/surface/useLanding';
import { randomUUID } from '@/lib/uuid';
import { i18n } from '@/i18n/instance';
import type { Currency, CurrencyBacking, Item } from '@/types';
import ItemRows from './ItemRows';
import { useRenameField } from '@/lib/useCodeRename';
import { statCodeName } from '@/lib/statCodeNames';

/** The ⓘ body beside Currencies. */
// eslint-disable-next-line react-refresh/only-export-components -- the ⓘ copy stays beside its field; a reload costs nothing here
export const currenciesInfo = (): string => i18n.t(($) => $.editor.currenciesEditor.currenciesInfo);

const groupHeading = (group: CurrencyStatGroup): string => {
  switch (group.kind) {
    case 'persona': return group.persona.name;
    case 'global': return i18n.t(($) => $.editor.currenciesEditor.globalStats);
    case 'linked': return i18n.t(($) => $.editor.currenciesEditor.linkedToPersonas);
  }
};

const kindLabel = (kind: CurrencyBacking['kind']): string => {
  switch (kind) {
    case 'stat': return i18n.t(($) => $.editor.currenciesEditor.kindStat);
    case 'items': return i18n.t(($) => $.editor.currenciesEditor.kindItems);
    case 'name': return i18n.t(($) => $.editor.currenciesEditor.kindName);
  }
};

const currencyRow = (id: string): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>('[data-currency-id]')].find((row) => row.dataset.currencyId === id) ?? null;

/** The Items tab's Currencies entry: the world's money, in order. The first is the one a new item takes. */
const CurrenciesEditor = () => {
  const { t } = useTranslation(['editor', 'shared']);
  // The Currencies share the Equipment page.
  useHelpFocus(EQUIPMENT_FOCUS);
  const currencies = useAuthoredWorld('currencies');
  const stats = useAuthoredWorld('stats');
  const statGroups = useAuthoredWorld('statGroups');
  const entities = useAuthoredWorld('entities');
  const placeholders = useDerivedWorld('allPlaceholders');
  const items = useAuthoredWorld('items');
  const itemGroups = useAuthoredWorld('itemGroups');
  const { setCurrencies, updateCurrency, removeCurrency } = useWorldActions();
  const tabOrder = useMemo(() => itemsInTabOrder(itemGroups, items), [itemGroups, items]);
  const groups = useMemo(() => currencyStatGroups({ stats, statGroups, entities }), [stats, statGroups, entities]);
  const collapse = useCardCollapse(currencies.map((c) => c.id));
  const [pending, setPending] = useState<{ currency: Currency; text: string } | null>(null);
  const reveal = useCurrencyReveal();
  const land = useLanding(currencyRow);
  const { open } = collapse;
  useEffect(() => {
    if (!reveal) return;
    open(reveal.currencyId);
    if (!reveal.keepFocus) land(reveal.currencyId);
    clearCurrencyReveal();
  }, [reveal, open, land]);
  // A Currency no item is priced in goes at once; one in use asks first.
  const askRemove = (currency: Currency) => {
    const text = currencyUsedBy(items, currency.id);
    if (text) setPending({ currency, text });
    else removeCurrency(currency.id);
  };
  const add = () => setCurrencies([
    ...currencies,
    { id: randomUUID(), name: i18n.t(($) => $.editor.currenciesEditor.newCurrency), backing: { kind: 'name' } },
  ]);
  const pendingName = labelPlaceholders(pending?.currency.name ?? '', placeholders);
  const onDragEnd = (event: DragEndEvent) => {
    const move = droppedMove(currencies, event);
    if (move) setCurrencies(arrayMove(currencies, ...move));
  };

  return (
    <div className="space-y-6" data-testid="currencies-editor">
      <div className="flex items-center gap-2">
        <h2 id="world-currencies-label" className="font-medium">{t(($) => $.editor.currenciesEditor.currencies)}</h2>
        <HintInfo field={t(($) => $.editor.currenciesEditor.currencies)}>{currenciesInfo()}</HintInfo>
      </div>
      {/* eslint-disable-next-line i18next/no-literal-string -- history field path, not text */}
      <div className="space-y-2" {...fieldFrame('currencies')}>
        {currencies.length > 0 && (
          <EditorDndContext onDragEnd={onDragEnd}>
            <StableSortableContext items={currencies} strategy={verticalListSortingStrategy}>
              <EditorRowList aria-labelledby="world-currencies-label">
                {currencies.map((currency, index) => (
                  <SortableCurrency
                    key={currency.id}
                    currency={currency}
                    isDefault={index === 0}
                    expanded={collapse.isOpen(currency.id)}
                    onToggle={() => collapse.toggle(currency.id)}
                    currencies={currencies}
                    items={tabOrder}
                    groups={groups}
                    label={(name) => labelPlaceholders(name, placeholders)}
                    onChange={updateCurrency}
                    onRemove={() => askRemove(currency)}
                  />
                ))}
              </EditorRowList>
            </StableSortableContext>
          </EditorDndContext>
        )}
        <Button variant="outline" size="sm" onClick={add}>
          <Plus className="mr-1 h-4 w-4" aria-hidden />{t(($) => $.editor.currenciesEditor.addCurrency)}
        </Button>
      </div>
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(open) => { if (!open) setPending(null); }}
        title={pendingName
          ? t(($) => $.editor.currenciesEditor.deleteTitleNamed, { name: pendingName })
          : t(($) => $.editor.currenciesEditor.deleteTitleUnnamed)}
        description={pending?.text ?? ''}
        confirmLabel={t(($) => $.shared.buttons.delete)}
        destructive
        onConfirm={() => {
          if (pending) removeCurrency(pending.currency.id);
          setPending(null);
        }}
      />
    </div>
  );
};

/** A Currency's row: its name, its Default mark and type, and its fields below while expanded. */
function SortableCurrency({ currency, currencies, items, groups, isDefault, expanded, onToggle, label, onChange, onRemove }: {
  currency: Currency;
  currencies: readonly Currency[];
  items: readonly Item[];
  groups: readonly CurrencyStatGroup[];
  isDefault: boolean;
  expanded: boolean;
  onToggle: () => void;
  label: (name: string) => string;
  onChange: (currency: Currency) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation('editor');
  const { attributes, listeners, setNodeRef, ...drag } = useSortable({ id: currency.id });
  const { backing } = currency;
  const firstStat = groups[0]?.stats[0];
  const placeholders = useDerivedWorld('allPlaceholders');
  const rename = useRenameField({
    root: 'currencies', value: currency.name, siblings: currencies, ownId: currency.id, codeNameOf: (name) => statCodeName(name, placeholders),
  });
  const name = label(currency.name);
  const title = name || t(($) => $.editor.currenciesEditor.unnamed);
  const selectionLabel = expanded
    ? (name ? t(($) => $.editor.currenciesEditor.collapseNamed, { name }) : t(($) => $.editor.currenciesEditor.collapseUnnamed))
    : (name ? t(($) => $.editor.currenciesEditor.expandNamed, { name }) : t(($) => $.editor.currenciesEditor.expandUnnamed));
  const deleteLabel = name ? t(($) => $.editor.currenciesEditor.deleteNamed, { name }) : t(($) => $.editor.currenciesEditor.deleteUnnamed);
  const kind = kindLabel(backing.kind);
  const pickKind = (kind: string) => {
    if (kind === backing.kind) return;
    if (kind === 'name') onChange({ ...currency, backing: { kind: 'name' } });
    else if (kind === 'stat' && firstStat) onChange({ ...currency, backing: { kind: 'stat', statId: firstStat.id } });
    else if (kind === 'items') onChange({ ...currency, backing: { kind: 'items', items: [] } });
  };
  return (
    // The node wraps the row and its fields, so an expanded Currency moves as one piece.
    <div ref={setNodeRef} style={dragStyle(drag)} data-currency-id={currency.id}>
      <EditorRow
        gripProps={{ ...attributes, ...listeners }}
        selected={false}
        onSelect={onToggle}
        selectionLabel={selectionLabel}
        lead="chevron"
        collapsed={!expanded}
        onToggleCollapse={onToggle}
        attached={expanded}
        label={title}
        meta={<span className="block truncate max-sm:max-w-20">{isDefault ? t(($) => $.editor.currenciesEditor.defaultKind, { kind }) : kind}</span>}
        actions={[{ icon: <X className="h-4 w-4" />, destructive: true, title: deleteLabel, onClick: onRemove }]}
      />
      {expanded && (
        <div className="grid gap-3 rounded-b-md border border-t-0 border-border p-3">
          <div className="flex flex-wrap items-center gap-2">
            <WorldInput
              aria-label={t(($) => $.editor.currenciesEditor.currencyName)}
              className="h-8 w-40"
              value={currency.name}
              onChange={(e) => onChange({ ...currency, name: e.target.value })}
              onFocus={rename.onFocus} onBlur={rename.onBlur} onKeyDown={(e) => { if (e.key === 'Enter') rename.onSubmit(); }}
            />
            <Select value={backing.kind} onValueChange={pickKind}>
              <SelectTrigger className="h-8 w-32" aria-label={t(($) => $.editor.currenciesEditor.currencyType)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="stat" disabled={!firstStat}>{kindLabel('stat')}</SelectItem>
                <SelectItem value="name">{kindLabel('name')}</SelectItem>
                <SelectItem value="items">{kindLabel('items')}</SelectItem>
              </SelectContent>
            </Select>
            {backing.kind === 'stat' && (
              <Select value={backing.statId} onValueChange={(statId) => onChange({ ...currency, backing: { kind: 'stat', statId } })}>
                <SelectTrigger className="h-8 w-48" aria-label={t(($) => $.editor.currenciesEditor.currencyStat)}>
                  <SelectValue placeholder={t(($) => $.editor.currenciesEditor.selectStat)} />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((group) => (
                    <SelectGroup key={group.kind === 'persona' ? group.persona.id : group.kind}>
                      <SelectLabel>{label(groupHeading(group))}</SelectLabel>
                      {group.stats.map((stat) => <SelectItem key={stat.id} value={stat.id}>{label(stat.name)}</SelectItem>)}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          {backing.kind === 'items' && (
            <ItemRows
              currency={currency}
              rows={backing.items}
              items={items}
              currencies={currencies}
              label={label}
              onChange={(rows) => onChange({ ...currency, backing: { kind: 'items', items: rows } })}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default CurrenciesEditor;
