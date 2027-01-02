import { useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { toastError } from '@/lib/linkToast';
import { HelpButton } from '@/components/HelpButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CollapsibleSection } from '@/components/ui/collapsible-section';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, dialogTitleControl,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hint, Meta } from '@/components/ui/typography';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  actionChoices, defaultAction, diffContent, diffHasChanges,
  type ContentDiff, type UpdateAction, type UpdateRow,
} from '@/lib/componentUpdates';
import { applyUpdate, liveCopyFor, liveWorldFor, type LiveWorld } from '@/lib/componentUpdateRun';
import { blueprintChipsRemovedNotice } from '@/lib/blueprintChips';
import { contentLinkLabel } from '@/lib/contentLink';
import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import { loadVrmLookup } from '@/lib/libraryVrm';
import type { NamedHash } from '@/lib/vrmPickMatch';
import { loadMediaLookup } from '@/lib/libraryMedia';
import { useMountedRef } from '@/lib/useMountedRef';
import WorldStorageService from '@/services/WorldStorageService';
import type { Dictionary, Entity, GameLocation, MediaList, WorldOverview, WorldVrmStore } from '@/types';

/** A row's key. A world can hold the same library item twice, so the copy is part of the identity. */
const rowKey = (row: UpdateRow) => `${row.worldId}:${row.itemId}`;

/** Two values side by side, under what they belong to. `side` names where the incoming value came from. */
function Comparison({ label, current, incoming, side }: {
  label: string; current?: string; incoming?: string; side: string;
}) {
  const { t } = useTranslation('game');
  return (
    <div className="space-y-1 rounded-md border p-2">
      <p className="text-meta font-medium">{label}</p>
      {current !== undefined && (
        <Meta as="p" className="whitespace-pre-wrap break-words">
          <span className="font-medium">{t(($) => $.game.updateAvailable.thisWorld)} </span>{current}
        </Meta>
      )}
      {incoming !== undefined && (
        <Meta as="p" className="whitespace-pre-wrap break-words">
          <span className="font-medium">{t(($) => $.game.updateAvailable.sideLabel, { side })} </span>{incoming}
        </Meta>
      )}
    </div>
  );
}

/** One group of entry comparisons, drawn only when the group has something in it. */
function EntryGroup({ title, rows, side }: {
  title: string; rows: ContentDiff['changedEntries']; side: string;
}) {
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <Meta as="p" className="font-medium">{title}</Meta>
      {rows.map((row) => (
        <Comparison
          key={`${title}:${row.key}`}
          label={row.label}
          current={row.current}
          incoming={row.incoming}
          side={side}
        />
      ))}
    </div>
  );
}

/** What the source changed, changed content first and unchanged content behind its own disclosure. */
function ChangeList({ diff, side }: { diff: ContentDiff; side: string }) {
  const { t } = useTranslation('game');
  const [showUnchanged, setShowUnchanged] = useState(false);
  const unchangedCount = diff.unchanged.length + diff.unchangedEntries.length;

  return (
    <div className="space-y-3">
      {!diffHasChanges(diff) && (
        <Meta as="p">{t(($) => $.game.updateAvailable.noChanges)}</Meta>
      )}
      {diff.changed.map((row) => (
        <Comparison key={row.field} label={row.label} current={row.current} incoming={row.incoming} side={side} />
      ))}
      <EntryGroup title={t(($) => $.game.updateAvailable.changedEntries)} rows={diff.changedEntries} side={side} />
      <EntryGroup title={t(($) => $.game.updateAvailable.addedEntries)} rows={diff.addedEntries} side={side} />
      <EntryGroup title={t(($) => $.game.updateAvailable.removedEntries)} rows={diff.removedEntries} side={side} />

      {unchangedCount > 0 && (
        <CollapsibleSection
          title={(
            <Trans
              t={t}
              i18nKey={($) => $.game.updateAvailable.unchangedContent}
              values={{ value: unchangedCount }}
              components={{ meta: <Meta /> }}
            />
          )}
          open={showUnchanged}
          onOpenChange={setShowUnchanged}
        >
          {diff.unchanged.map((row) => (
            <Comparison key={row.field} label={row.label} current={row.current} side={side} />
          ))}
          <EntryGroup title={t(($) => $.game.updateAvailable.unchangedEntries)} rows={diff.unchangedEntries} side={side} />
        </CollapsibleSection>
      )}
    </div>
  );
}

/** One world, its chosen action, and the comparison it can open. */
function WorldUpdateRow({ row, action, diff, failure, busy, side, onChoose, onExpand, onRetry }: {
  row: UpdateRow;
  action: UpdateAction;
  /** What the comparison calls the incoming side. */
  side: string;
  /** The comparison, once View Changes has loaded it. */
  diff: ContentDiff | null | undefined;
  failure?: string;
  busy: boolean;
  onChoose: (action: UpdateAction) => void;
  onExpand: () => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation('game');
  const [open, setOpen] = useState(false);
  const choices = actionChoices(row.state);
  const selectId = `update-action-${rowKey(row)}`;

  return (
    <li className="space-y-2 rounded-md border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-label font-medium">{row.worldName}</p>
          <Meta as="p" className="truncate">{row.itemName}</Meta>
        </div>
        <Badge variant="secondary" className="shrink-0">{contentLinkLabel(row.state)}</Badge>
      </div>

      {failure ? (
        <>
          <p className="text-meta text-destructive">{failure}</p>
          <Button variant="outline" size="sm" disabled={busy} onClick={onRetry}>{t(($) => $.game.updateAvailable.retry)}</Button>
        </>
      ) : (
        <>
          <Select value={action} onValueChange={(next) => onChoose(next as UpdateAction)} disabled={busy}>
            <SelectTrigger id={selectId} className="w-full" aria-label={t(($) => $.game.updateAvailable.actionFor, { world: row.worldName })}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map((choice) => (
                <SelectItem key={choice.value} value={choice.value}>{choice.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {row.state === 'local-replacement' && (
            <Hint>
              <Trans t={t} i18nKey={($) => $.game.updateAvailable.keepMineHint} components={{ strong: <strong /> }} />
            </Hint>
          )}

          <CollapsibleSection
            title={t(($) => $.game.updateAvailable.viewChanges)}
            open={open}
            onOpenChange={(next) => { setOpen(next); if (next) onExpand(); }}
          >
            {diff === undefined ? <Meta as="p">{t(($) => $.game.updateAvailable.readingCopy)}</Meta>
              : diff === null ? <p className="text-meta text-destructive">{t(($) => $.game.updateAvailable.couldNotReadCopy)}</p>
                : <ChangeList diff={diff} side={side} />}
          </CollapsibleSection>
        </>
      )}
    </li>
  );
}

/** A review whose incoming content came from an imported file rather than from the library item. */
export interface IncomingFile {
  /** What each comparison calls the incoming side. One word, because it labels a value inline. */
  label: string;
  /** The sentence the review opens with. */
  description: string;
  /** Write the incoming content into the library item. Run once before the rows are applied, so every
   *  world updates to the revision the item then holds. Must be safe to run again after a retry.
   *  Returns the content as stored, or null where nothing was written and the review is over. */
  commit: () => Promise<LinkableContent | null>;
  /** An Avatar the file carries and the library lacks, under the id the content picks it by. */
  avatar?: [string, NamedHash];
}

export interface UpdateAvailableDialogProps {
  /** The library item the review is for. Null draws nothing. */
  source: LibrarySource | null;
  /** The item's content, for Update and for every comparison. Null where the item's content is gone. */
  sourceData: LinkableContent | null;
  /** The worlds behind the source, from `affectedCopies`. */
  rows: UpdateRow[];
  /** Worlds whose copies are held in memory, read and written there rather than in storage. */
  live?: LiveWorld[];
  /** Present when the review is about a file the player imported. */
  incoming?: IncomingFile;
  onClose: () => void;
}

/**
 * The player's review of one library item's update, world by world.
 *
 * Choosing an action changes nothing. Apply Updates runs the whole list, one world at a time: a world
 * that fails keeps the content it had and offers Retry, while every other world's result stands.
 */
export function UpdateAvailableDialog({
  source, sourceData, rows, live, incoming, onClose,
}: UpdateAvailableDialogProps) {
  const { t } = useTranslation(['game', 'shared']);
  const [actions, setActions] = useState<Record<string, UpdateAction>>({});
  const [diffs, setDiffs] = useState<Record<string, ContentDiff | null | undefined>>({});
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [applying, setApplying] = useState(false);
  const mounted = useMountedRef();

  // Each review starts fresh: the defaults its rows' states imply, and nothing read or attempted yet.
  useEffect(() => {
    setActions(Object.fromEntries(rows.map((row) => [rowKey(row), defaultAction(row.state)])));
    setDiffs({});
    setFailures({});
  }, [rows]);

  const failed = Object.keys(failures);
  const shown = useMemo(
    () => (failed.length ? rows.filter((row) => failures[rowKey(row)]) : rows),
    [rows, failures, failed.length],
  );

  /** Read one world's copy so its comparison can be drawn. Read once per row, on first expand. */
  const loadDiff = async (row: UpdateRow) => {
    const key = rowKey(row);
    if (key in diffs || !sourceData) return;
    setDiffs((held) => ({ ...held, [key]: undefined }));
    try {
      const world = liveWorldFor(live, row);
      const { copy, vrmStore, mediaList, locations } = world
        ? { copy: liveCopyFor(world, row), locations: world.read().locations ?? [], ...world.read().worldOverview }
        : await readStoredCopy(row);
      const [vrm, media] = await Promise.all([
        loadVrmLookup(vrmStore),
        loadMediaLookup([copy, sourceData].flatMap((side) => (side && !('entries' in side) ? [side] : [])), mediaList),
      ]);
      if (!mounted.current) return;
      const lookup = incoming?.avatar ? { ...vrm, library: new Map([...vrm.library, incoming.avatar]) } : vrm;
      setDiffs((held) => ({ ...held, [key]: copy ? diffContent(copy, sourceData, lookup, locations, media) : null }));
    } catch {
      setDiffs((held) => ({ ...held, [key]: null }));
    }
  };

  const runRows = async (targets: UpdateRow[]) => {
    if (!source) return;
    setApplying(true);
    const broke: Record<string, string> = {};
    let done = 0;
    let chipsRemoved = 0;
    // What a world takes: a file's content is what the commit stored, not what it arrived as.
    let data = sourceData;
    // The library item takes the incoming content first: a world told to update follows that item, so
    // updating a world before the item holds the revision would leave the two disagreeing.
    if (incoming) {
      try {
        const stored = await incoming.commit();
        if (!stored) {
          if (mounted.current) setApplying(false);
          return;
        }
        data = stored;
      } catch (error) {
        setApplying(false);
        toastError(error, t(($) => $.game.updateAvailable.couldNotSaveImported));
        return;
      }
    }
    for (const row of targets) {
      try {
        chipsRemoved += await applyUpdate(row, actions[rowKey(row)] ?? defaultAction(row.state), source, data, live);
        done += 1;
      } catch (error) {
        broke[rowKey(row)] = (error as Error).message || t(($) => $.game.updateAvailable.couldNotUpdateWorld, { world: row.worldName });
      }
    }
    // Only the rows this run attempted change: a Retry on one world must leave another world's failure
    // standing, rather than closing the review over a world that was never updated.
    const attempted = new Set(targets.map(rowKey));
    const left = Object.fromEntries(
      Object.entries(failures).filter(([key]) => !attempted.has(key)).concat(Object.entries(broke)),
    );
    setFailures(left);
    setApplying(false);

    if (done) toast.success(done === 1
      ? t(($) => $.game.updateAvailable.updatedOneWorld)
      : t(($) => $.game.updateAvailable.updatedWorlds, { count: done }));
    if (chipsRemoved) toast.info(blueprintChipsRemovedNotice(chipsRemoved, 'arrival'));
    const stuck = Object.keys(left).length;
    if (stuck) {
      toast.error(stuck === 1
        ? t(($) => $.game.updateAvailable.couldNotUpdateOneWorld)
        : t(($) => $.game.updateAvailable.couldNotUpdateWorlds, { count: stuck }));
      return;
    }
    onClose();
  };

  const open = !!source;
  const sourceName = source?.name ?? '';
  const newVersion = rows[0]?.kind === 'dictionary'
    ? t(($) => $.game.updateAvailable.newVersionDictionary, { name: sourceName })
    : t(($) => $.game.updateAvailable.newVersionEntity, { name: sourceName });

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !applying) onClose(); }}>
      <DialogContent surface="componentUpdates" className="flex max-h-[85dvh] flex-col sm:max-w-[640px]">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            {t(($) => $.game.updateAvailable.title)}
            {/* eslint-disable-next-line i18next/no-literal-string -- names the help topic's tab to open, an id the registry matches */}
            <HelpButton topicId="library.linkedContent" initialTab="Updates" className={dialogTitleControl} />
          </DialogTitle>
          <DialogDescription>
            {failed.length
              ? t(($) => $.game.updateAvailable.notUpdated)
              : incoming?.description ?? newVersion}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="-mx-1 min-h-0 flex-1 px-1">
          <ul className="space-y-3 pr-1">
            {shown.map((row) => {
              const key = rowKey(row);
              return (
                <WorldUpdateRow
                  key={key}
                  row={row}
                  action={actions[key] ?? defaultAction(row.state)}
                  diff={diffs[key]}
                  failure={failures[key]}
                  busy={applying}
                  side={incoming?.label ?? t(($) => $.game.updateAvailable.librarySide)}
                  onChoose={(next) => setActions((held) => ({ ...held, [key]: next }))}
                  onExpand={() => { void loadDiff(row); }}
                  onRetry={() => { void runRows([row]); }}
                />
              );
            })}
          </ul>
        </ScrollArea>

        <DialogFooter className="shrink-0">
          <Button variant="outline" disabled={applying} onClick={onClose}>
            {failed.length ? t(($) => $.shared.buttons.close) : t(($) => $.shared.buttons.cancel)}
          </Button>
          {!failed.length && (
            <Button disabled={applying} onClick={() => { void runRows(rows); }}>
              {applying ? t(($) => $.game.updateAvailable.applying) : t(($) => $.game.updateAvailable.applyUpdates)}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One stored world's copy, for a comparison. */
async function readStoredCopy(row: UpdateRow): Promise<{
  copy: LinkableContent | undefined; vrmStore: WorldVrmStore | undefined; mediaList: MediaList | undefined; locations: GameLocation[];
}> {
  const data = await WorldStorageService.getWorldData(row.worldId) as {
    entities?: Entity[]; dictionaries?: Dictionary[]; worldOverview?: WorldOverview; locations?: GameLocation[];
  };
  const list = row.kind === 'dictionary' ? data.dictionaries : data.entities;
  return {
    copy: list?.find((item) => item.id === row.itemId), vrmStore: data.worldOverview?.vrmStore,
    mediaList: data.worldOverview?.mediaList, locations: data.locations ?? [],
  };
}
