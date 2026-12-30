import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Meta } from '@/components/ui/typography';
import { useAuthoredWorld, useDerivedWorld } from '@/contexts/authoredWorldStore';
import { fieldFrame } from '@/lib/historyField';
import { labelPlaceholders } from '@/lib/placementLetters';
import { PlacementRows } from '@/managers/PlacementsSection';
import type { Placement, PlacementWhere } from '@/types';

/** A recipient's select value. */
// eslint-disable-next-line i18next/no-literal-string -- a select value, not text
const whereKey = (where: PlacementWhere) => (where.kind === 'you' ? 'you' : `${where.kind}:${where.id}`);

function keyWhere(key: string): PlacementWhere {
  if (key === 'you') return { kind: 'you' };
  const [kind, ...rest] = key.split(':');
  return { kind: kind === 'location' ? 'location' : 'entity', id: rest.join(':') };
}

/** One Option value's Starting Items, each with who gets it. */
export function OptionItemsField({ state, name, placements, onChange, valueId }: {
  /** The boolean Option state the heading names. Absent for a choice value. */
  state?: 'on' | 'off';
  /** What each control is named after. */
  name: string;
  placements: readonly Placement[] | undefined;
  onChange: (next: Placement[] | undefined) => void;
  valueId: string;
}) {
  const { t } = useTranslation('editor');
  const entities = useAuthoredWorld('entities');
  const locations = useAuthoredWorld('locations');
  const placeholders = useDerivedWorld('allPlaceholders');
  const labelId = useId();
  const label = (text: string, fallback: string) => labelPlaceholders(text, placeholders) || fallback;
  const recipient = (p: Placement, onWhere: (where: PlacementWhere) => void) => (
    <Select value={whereKey(p.where)} onValueChange={(key) => onWhere(keyWhere(key))}>
      <SelectTrigger className="w-44 min-w-0 shrink" aria-label={t(($) => $.editor.optionItemsField.recipientNamed, { name })}>
        <SelectValue placeholder={t(($) => $.editor.optionItemsField.selectRecipient)} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="you">{t(($) => $.editor.optionItemsField.you)}</SelectItem>
        {entities.length > 0 && (
          <SelectGroup>
            <SelectLabel>{t(($) => $.editor.optionItemsField.entities)}</SelectLabel>
            {entities.map((e) => <SelectItem key={e.id} value={`entity:${e.id}`}>{label(e.name, t(($) => $.editor.optionItemsField.unnamedEntity))}</SelectItem>)}
          </SelectGroup>
        )}
        {locations.length > 0 && (
          <SelectGroup>
            <SelectLabel>{t(($) => $.editor.optionItemsField.locations)}</SelectLabel>
            {locations.map((l) => <SelectItem key={l.id} value={`location:${l.id}`}>{label(l.name, t(($) => $.editor.optionItemsField.unnamedLocation))}</SelectItem>)}
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  );
  return (
    <div
      className="space-y-2"
      // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
      {...fieldFrame('placements', valueId)}
    >
      <Meta as="p" id={labelId} className="font-medium">
        {state === 'on' ? t(($) => $.editor.optionItemsField.startingItemsWhenOn)
          : state === 'off' ? t(($) => $.editor.optionItemsField.startingItemsWhenOff)
          : t(($) => $.editor.optionItemsField.startingItems)}
      </Meta>
      <PlacementRows
        rows={placements ?? []} onRowsChange={(next) => onChange(next.length ? next : undefined)}
        where={{ kind: 'you' }} recipient={recipient} ariaPrefix={`${name} `} labelledBy={labelId}
      />
    </div>
  );
}
