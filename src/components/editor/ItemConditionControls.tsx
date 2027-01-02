import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { itemIdentity } from '@/lib/items';
import type { ItemCondition } from '@/types';

// eslint-disable-next-line no-restricted-syntax -- the Select's value id for no identity check, not text
const ANY = 'any';

/** `condition` with its State word set; a blank word clears the check. */
const withState = (condition: ItemCondition, text: string): ItemCondition => {
  const { state: _state, ...rest } = condition;
  const state = text.trim();
  return state ? { ...rest, state } : rest;
};

/** `condition` with its identity set; `any` clears the check. */
const withIdentity = (condition: ItemCondition, value: string): ItemCondition => {
  const { identity: _identity, ...rest } = condition;
  const identity = itemIdentity(value);
  return identity ? { ...rest, identity } : rest;
};

/**
 * The controls an item Condition chip carries: the State word an instance must have and whether the instance must be
 * identified. `accepts` says whether a replacement would repeat another Condition in the Requirement; such an
 * identity is disabled and such a word stays a draft until a blur puts the Condition's own word back.
 */
export function ItemConditionControls({ condition, accepts, onChange }: {
  condition: ItemCondition;
  accepts: (next: ItemCondition) => boolean;
  onChange: (next: ItemCondition) => void;
}) {
  const { t } = useTranslation('editor');
  const identities: readonly { value: string; label: string }[] = [
    { value: ANY, label: t(($) => $.editor.itemConditionControls.identity.any) },
    { value: 'identified', label: t(($) => $.editor.itemConditionControls.identity.identified) },
    { value: 'unidentified', label: t(($) => $.editor.itemConditionControls.identity.unidentified) },
  ];
  const [draft, setDraft] = useState(condition.state ?? '');
  // A change from outside, such as an undo, replaces the draft.
  useEffect(() => setDraft((prev) => (prev.trim() === (condition.state ?? '') ? prev : condition.state ?? '')), [condition.state]);
  return (
    <>
      <Input
        size="sm"
        aria-label={t(($) => $.editor.itemConditionControls.state)}
        placeholder={t(($) => $.editor.itemConditionControls.anyState)}
        className="h-6 w-24 shrink-0 px-2"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          const next = withState(condition, e.target.value);
          if (accepts(next)) onChange(next);
        }}
        onBlur={() => setDraft(condition.state ?? '')}
      />
      <Select value={condition.identity ?? ANY} onValueChange={(v) => onChange(withIdentity(condition, v))}>
        <SelectTrigger size="sm" aria-label={t(($) => $.editor.itemConditionControls.identityLabel)} className="h-6 w-auto shrink-0 gap-1 px-2 text-helper">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="min-w-0">
          {identities.map((o) => (
            <SelectItem
              key={o.value}
              value={o.value}
              disabled={o.value !== (condition.identity ?? ANY) && !accepts(withIdentity(condition, o.value))}
              className="pl-7 pr-3 text-helper"
            >
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
