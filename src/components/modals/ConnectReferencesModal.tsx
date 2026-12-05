import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Meta } from '@/components/ui/typography';
import {
  allReferencesAnswered, CREATE_NEW,
  type ReferenceChoices, type ReferenceKind, type ReferenceRow,
} from '@/lib/worldReferences';
import { formatList } from '@/i18n/formatLocale';

const groupKinds: readonly ReferenceKind[] = ['placeholder', 'location'];

/**
 * One reference: what the content calls it and what this world answers with.
 *
 * Each candidate carries its values beside its name, so two Placeholders of the same name are two different
 * rows to choose between rather than one label written twice. The chosen one keeps them in the closed
 * selector, which is the preview of what this world would supply.
 */
const ReferenceRowFields = ({ row, choice, onChoose }: {
  row: ReferenceRow;
  choice: string | undefined;
  onChoose: (value: string) => void;
}) => {
  const { t } = useTranslation('game');
  // The values a placeholder holds, in one line. A reference with no values reads as empty rather than as a
  // blank the author might take for a loading state.
  const valueLine = (values: string[]) => (values.length ? formatList(values, 'unit') : t(($) => $.game.connectReferences.noValues));
  return (
    <div className="space-y-1 rounded-md border p-2">
      <div className="min-w-0">
        <Meta as="p">{t(($) => $.game.connectReferences.reference)}</Meta>
        <p className="truncate text-label font-medium">{row.name}</p>
        {row.kind === 'placeholder' && <Meta as="p" className="truncate">{valueLine(row.expects)}</Meta>}
      </div>
      <Meta as="p" className="pt-1">{t(($) => $.game.connectReferences.useInThisWorld)}</Meta>
      <Select value={choice ?? ''} onValueChange={onChoose}>
        <SelectTrigger aria-label={t(($) => $.game.connectReferences.useInThisWorldFor, { name: row.name })}>
          <SelectValue placeholder={t(($) => $.game.connectReferences.selectOne)} />
        </SelectTrigger>
        {/* The values a candidate carries can run long, so the list holds the selector's own width. */}
        <SelectContent className="max-w-[var(--radix-select-trigger-width)]">
          {row.candidates.map((candidate) => (
            <SelectItem key={candidate.id} value={candidate.id} className="[&>span:last-child]:min-w-0">
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="shrink-0">{candidate.name}</span>
                {row.kind === 'placeholder' && (
                  <span className="truncate text-muted-foreground">{valueLine(candidate.values)}</span>
                )}
              </span>
            </SelectItem>
          ))}
          <SelectItem value={CREATE_NEW}>{t(($) => $.game.connectReferences.createNew)}</SelectItem>
        </SelectContent>
      </Select>
      {row.ambiguous && <Meta as="p">{t(($) => $.game.connectReferences.ambiguous)}</Meta>}
    </div>
  );
};

/**
 * Connect what a piece of linked content expects to what this world holds.
 *
 * A source names a Placeholder or a location by its own id, which means nothing here. Each row offers this
 * world's own, with the one carrying the same name preselected; two of that name preselect nothing. The
 * confirming button waits until every row carries an answer, so content never goes in half-connected.
 *
 * The same dialog repairs a copy already in the world, which is what `confirmLabel` and the absent Back
 * button distinguish.
 */
const ConnectReferencesModal = ({ rows, choices, confirmLabel, onChoose, onBack, onCancel, onConfirm }: {
  /** The open references, or an empty list while nothing is being connected. */
  rows: ReferenceRow[] | null;
  choices: ReferenceChoices;
  /** "Connect & Add" while adding, "Save Connections" while repairing. */
  confirmLabel: string;
  onChoose: (key: string, value: string) => void;
  /** Returns to the picker with the picks kept. Absent while repairing, which has nothing to go back to. */
  onBack?: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) => {
  const { t } = useTranslation(['game', 'shared']);
  if (!rows?.length) return null;
  return (
    <Dialog open onOpenChange={(next) => { if (!next) onCancel(); }}>
      <DialogContent surface="connectReferences" className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{t(($) => $.game.connectReferences.title)}</DialogTitle>
          <DialogDescription>{t(($) => $.game.connectReferences.description)}</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[50dvh] pr-2">
          <div className="space-y-2">
            {groupKinds.map((kind) => {
              const inGroup = rows.filter((row) => row.kind === kind);
              if (!inGroup.length) return null;
              return (
                <Fragment key={kind}>
                  <Meta as="p" className="pt-1 font-medium">
                    {kind === 'placeholder' ? t(($) => $.game.connectReferences.placeholders) : t(($) => $.game.connectReferences.locations)}
                  </Meta>
                  {inGroup.map((row) => (
                    <ReferenceRowFields
                      key={row.key}
                      row={row}
                      choice={choices[row.key]}
                      onChoose={(value) => onChoose(row.key, value)}
                    />
                  ))}
                </Fragment>
              );
            })}
          </div>
        </ScrollArea>
        <DialogFooter>
          {onBack && <Button variant="outline" onClick={onBack}>{t(($) => $.shared.buttons.back)}</Button>}
          <Button variant="outline" onClick={onCancel}>{t(($) => $.shared.buttons.cancel)}</Button>
          <Button onClick={onConfirm} disabled={!allReferencesAnswered(rows, choices)}>{confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ConnectReferencesModal;
