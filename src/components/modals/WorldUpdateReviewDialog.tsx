import { useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { HelpButton } from '@/components/HelpButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, dialogTitleControl,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hint, Meta } from '@/components/ui/typography';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { KIND_LABELS } from '@/lib/catalogKinds';
import { actionChoices, type UpdateAction } from '@/lib/componentUpdates';
import { contentLinkLabel } from '@/lib/contentLink';
import {
  defaultWorldUpdateAction, worldUpdateRowKey, type WorldUpdateRow, type WorldUpdateRowKind,
} from '@/lib/worldUpdateReview';
import type { WorldUpdateReview } from '@/lib/useDownloadCoordinator';

/** The groups of rows, in the order they are drawn. */
const groupKinds: readonly WorldUpdateRowKind[] = ['changed', 'added', 'dropped'];

/** What a group of rows is called, and what Apply does to the rows in it. */
function GroupHeading({ kind }: { kind: WorldUpdateRowKind }) {
  const { t } = useTranslation('game');
  let title: string;
  let note: string | undefined;
  switch (kind) {
    case 'changed':
      title = t(($) => $.game.worldUpdateReview.changedContent);
      break;
    case 'added':
      title = t(($) => $.game.worldUpdateReview.newRequiredContent);
      note = t(($) => $.game.worldUpdateReview.newRequiredContentNote);
      break;
    case 'dropped':
      title = t(($) => $.game.worldUpdateReview.noLongerRequired);
      note = t(($) => $.game.worldUpdateReview.noLongerRequiredNote);
      break;
  }
  return (
    <>
      <p className="text-label font-medium">{title}</p>
      {note && <Meta as="p">{note}</Meta>}
    </>
  );
}

/** The line under a row's name: which library the component belongs to, and whether Apply can reach it. */
function rowDetail(row: WorldUpdateRow): string {
  const library = row.library ? KIND_LABELS[row.library].one : '';
  if (!row.unavailable) return library;
  return library
    ? i18n.t(($) => $.game.worldUpdateReview.libraryNotOnCommunity, { library })
    : i18n.t(($) => $.game.worldUpdateReview.notOnCommunity);
}

/** One component, with the choice it offers or the outcome it states. */
function ComponentRow({ row, action, onChoose }: {
  row: WorldUpdateRow;
  action: UpdateAction;
  onChoose: (action: UpdateAction) => void;
}) {
  const { t } = useTranslation('game');
  const choices = row.rowKind === 'changed' ? actionChoices(row.state ?? 'linked') : [];

  return (
    <li className="space-y-2 rounded-md border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-label font-medium">{row.name}</p>
          <Meta as="p">{rowDetail(row)}</Meta>
        </div>
        {/* The state is what decides a changed row's default, so it is shown there. On a dropped row it
            would contradict the group's own note, which says the copy stops following anything. */}
        {row.rowKind === 'changed' && row.state && (
          <Badge variant="secondary" className="shrink-0">{contentLinkLabel(row.state)}</Badge>
        )}
      </div>

      {choices.length > 0 && (
        <>
          {row.state === 'local-replacement' && (
            <Hint>
              <Trans t={t} i18nKey={($) => $.game.worldUpdateReview.keepMineHint} components={{ b: <b /> }} />
            </Hint>
          )}
          <Select value={action} onValueChange={(next) => onChoose(next as UpdateAction)}>
            <SelectTrigger className="w-full" aria-label={t(($) => $.game.worldUpdateReview.actionFor, { name: row.name })}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map((choice) => (
                <SelectItem key={choice.value} value={choice.value}>{choice.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      )}
    </li>
  );
}

export interface WorldUpdateReviewDialogProps {
  open: boolean;
  /** The review to draw. Held through the close animation, so it outlives `open`. */
  review: WorldUpdateReview | null;
  /** Run the update with these actions, keyed as `worldUpdateRowKey` names the rows. */
  onApply: (actions: Record<string, UpdateAction>) => void;
  onCancel: () => void;
}

/**
 * The player's review of one world update, before any of it is written.
 *
 * Updating an installed copy replaces its content with the author's current version, which reaches every
 * linked component in it. This is where the player says which of those they keep. Choosing changes
 * nothing; Apply Updates runs the whole world in one write.
 */
export function WorldUpdateReviewDialog({ open, review, onApply, onCancel }: WorldUpdateReviewDialogProps) {
  const { t } = useTranslation(['game', 'shared']);
  const [actions, setActions] = useState<Record<string, UpdateAction>>({});

  // Each review starts on the defaults its rows imply.
  useEffect(() => {
    setActions(Object.fromEntries((review?.rows ?? []).map((row) => [worldUpdateRowKey(row), defaultWorldUpdateAction(row)])));
  }, [review]);

  const groups = useMemo(
    () => groupKinds.map((kind) => ({ kind, rows: (review?.rows ?? []).filter((row) => row.rowKind === kind) }))
      .filter((group) => group.rows.length > 0),
    [review],
  );

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onCancel(); }}>
      <DialogContent surface="worldUpdate" className="flex max-h-[85dvh] flex-col sm:max-w-[640px]">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            {t(($) => $.game.worldUpdateReview.title)}
            {/* eslint-disable-next-line i18next/no-literal-string -- names the help topic's tab to open, an id the registry matches */}
            <HelpButton topicId="library.linkedContent" initialTab="Updates" className={dialogTitleControl} />
          </DialogTitle>
          <DialogDescription>
            {t(($) => $.game.worldUpdateReview.description, { name: review?.localName ?? '' })}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="-mx-1 min-h-0 flex-1 px-1">
          <div className="space-y-4 pr-1">
            {groups.map((group) => (
              <section key={group.kind} className="space-y-2">
                <GroupHeading kind={group.kind} />
                <ul className="space-y-2">
                  {group.rows.map((row) => (
                    <ComponentRow
                      key={worldUpdateRowKey(row)}
                      row={row}
                      action={actions[worldUpdateRowKey(row)] ?? defaultWorldUpdateAction(row)}
                      onChoose={(next) => setActions((held) => ({ ...held, [worldUpdateRowKey(row)]: next }))}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </ScrollArea>

        <DialogFooter className="shrink-0">
          <Button variant="outline" onClick={onCancel}>{t(($) => $.shared.buttons.cancel)}</Button>
          <Button onClick={() => onApply(actions)}>{t(($) => $.game.worldUpdateReview.applyUpdates)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
