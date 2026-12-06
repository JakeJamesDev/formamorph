import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Unlink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Tip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { hintsLinked, withHint, withLink, withUnlink } from '@/lib/connectionEditing';
import type { Connection, LegKey, Placeholder } from '@/types';
import { PlaceholderNameField } from '@/components/prompt/PlaceholderField';
import type { ChipFocusHandle } from '@/components/prompt/ChipInput';
import { fieldFrame } from '@/lib/historyField';

/** One hint box: the leg it edits, its visible label, and its accessible name. */
export interface TravelHintLeg {
  key: LegKey;
  label: ReactNode;
  name: string;
}

/** A request to focus one leg's box. A new `nonce` refocuses the same leg. */
export interface TravelHintFocus {
  leg: LegKey;
  nonce: number;
}

/**
 * The link state one Connection holds while this component is mounted. `basis` is the record the state
 * belongs to: a record that arrives from anywhere else, such as an undo, is read again from its data.
 * `held` is the second box's text from before the last link.
 */
interface LinkRecord {
  linked: boolean;
  basis: Connection;
  held?: string;
}

/**
 * A Connection's Travel Hint boxes, first leg on top, with a vertical link toggle beside a two-way pair.
 * Linked, the first box writes both legs and the second box shows its text read-only.
 */
export function TravelHintPair({ connection, legs, idPrefix, onChange, focus, placeholders }: {
  connection: Connection;
  /** The world's placeholders. A connection has no owner, so its chips offer only global ones. */
  placeholders: Placeholder[];
  /** The legs the record has, in display order. The first is the one a link copies from. */
  legs: TravelHintLeg[];
  idPrefix: string;
  /** Receives every rewritten record. `typedLeg` names the box a keystroke went into, so a run is one edit. */
  onChange: (next: Connection, typedLeg?: LegKey) => void;
  focus?: TravelHintFocus | null;
}) {
  const { t } = useTranslation('editor');
  const [records, setRecords] = useState<Record<string, LinkRecord>>({});
  const boxes = useRef<Partial<Record<LegKey, ChipFocusHandle | null>>>({});

  useEffect(() => {
    if (focus) boxes.current[focus.leg]?.focus();
  }, [focus]);

  const [first, second] = legs;
  const record = records[connection.id];
  const linked = !!second && (record?.basis === connection ? record.linked : hintsLinked(connection));
  const firstHint = connection[first.key]?.hint ?? '';

  const write = (next: Connection, state: Omit<LinkRecord, 'basis'>, typedLeg?: LegKey) => {
    setRecords((current) => ({ ...current, [next.id]: { ...state, basis: next } }));
    onChange(next, typedLeg);
  };

  const editHint = (leg: LegKey, text: string) => {
    const edited = withHint(connection, leg, text);
    const next = linked ? withLink(edited, first.key) : edited;
    write(next, { linked, held: record?.held }, leg);
  };

  const toggle = () => {
    if (!second) return;
    if (linked) {
      const text = record?.held ?? connection[second.key]?.hint ?? '';
      write(withUnlink(connection, first.key, text), { linked: false });
    } else {
      write(withLink(connection, first.key), { linked: true, held: connection[second.key]?.hint ?? '' });
    }
  };

  const describedBy = `${idPrefix}-copies`;
  return (
    <div className="flex gap-1">
      <div className="min-w-0 flex-1 space-y-2">
        {legs.map(({ key, label, name }) => {
          const copy = linked && key === second?.key;
          return (
            // eslint-disable-next-line i18next/no-literal-string -- history field path, not text
            <div key={key} className="space-y-1" {...fieldFrame('connections', connection.id, key)}>
              <Label className="flex h-4 items-center gap-1" onClick={() => boxes.current[key]?.focus()}>{label}</Label>
              <PlaceholderNameField
                focusRef={(handle) => { boxes.current[key] = handle; }}
                value={copy ? firstHint : connection[key]?.hint ?? ''}
                placeholders={placeholders}
                readOnly={copy}
                ariaDescribedBy={copy ? describedBy : undefined}
                className={cn(copy && 'bg-muted text-muted-foreground')}
                onChange={(text) => editHint(key, text)}
                placeholder={t(($) => $.editor.travelHintPair.placeholder)}
                ariaLabel={name}
              />
            </div>
          );
        })}
        {linked && <span id={describedBy} className="sr-only">{t(($) => $.editor.travelHintPair.copies)}</span>}
      </div>
      {second && (
        <Tip tip={linked ? t(($) => $.editor.travelHintPair.unlinkTravelHints) : t(($) => $.editor.travelHintPair.linkTravelHints)}>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t(($) => $.editor.travelHintPair.linkTravelHints)}
            aria-pressed={linked}
            // The top margin is the first label's fixed height plus its gap, so the button spans only the boxes.
            className={cn('mt-5 h-auto w-7 shrink-0 self-stretch',linked ? 'text-primary' : 'text-muted-foreground')}
            onClick={toggle}
          >
            {linked
              ? <Link className="h-4 w-4 -rotate-45" aria-hidden="true" />
              : <Unlink className="h-4 w-4 -rotate-45" aria-hidden="true" />}
          </Button>
        </Tip>
      )}
    </div>
  );
}
