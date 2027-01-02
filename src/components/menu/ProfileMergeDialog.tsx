import type { TFunction } from 'i18next';
import { Trans, useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { FolderInput } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Hint, Meta } from '@/components/ui/typography';
import { SurfaceTab } from '@/components/ui/surface';
import { writesOf, type CategoryPlan, type CategoryResult, type MergeProgress } from '@/lib/profileMerge/engine';
import { MAX_AUTOSAVE_SLOTS } from '@/lib/autosave';
import { formatModelSize } from '@/lib/localModels';
import { MERGE_KEYS } from '@/lib/profileMerge/keys';
import type { ProfileMergeView } from './profileMergeView';

export interface AutosaveSettings {
  autosaveEnabled: boolean;
  /** The Autosaves Kept setting. */
  autosavesKept: number;
}

interface ProfileMergeDialogProps extends AutosaveSettings {
  /** Null keeps the dialog closed. */
  view: ProfileMergeView | null;
  onMerge: () => void;
  onNotNow: () => void;
  onDecline: () => void;
  onDone: () => void;
  /** Relaunches the app so it reads the settings the merge copied. */
  onRestart?: () => void;
}

/** Whether the merge copied a settings key: the app reads those once at load. */
const copiedSettings = (results: CategoryResult[]) => results.some((result) => result.key === MERGE_KEYS.settings && result.added > 0);

/** The counts above zero, each a whole phrase, between the separator. */
const counts = (t: TFunction<'game'>, parts: [number, (count: number) => string][]) =>
  parts.filter(([n]) => n > 0).map(([n, phrase]) => phrase(n)).join(t(($) => $.game.profileMerge.separator));

function OfferRows({ plans }: { plans: CategoryPlan[] }) {
  const { t } = useTranslation('game');
  return (
    <ul className="flex flex-col divide-y rounded-md border">
      {plans.filter((plan) => plan.add.length + plan.replace.length + plan.keep.length > 0).map((plan) => (
        <li key={plan.key} className="flex items-baseline justify-between gap-4 px-3 py-2">
          <span className="font-medium">{plan.label}</span>
          <Meta>
            {counts(t, [
              [plan.add.length, (count) => t(($) => $.game.profileMerge.offerNew, { count })],
              [plan.replace.length, (count) => t(($) => $.game.profileMerge.offerReplace, { count })],
              [plan.keep.length, (count) => t(($) => $.game.profileMerge.offerKept, { count })],
            ])}
          </Meta>
        </li>
      ))}
    </ul>
  );
}

/** How many autosaves stay behind, and how to bring more. Nothing when none do. */
function AutosavesOverLimit({ plans, autosaveEnabled, autosavesKept }: AutosaveSettings & { plans: CategoryPlan[] }) {
  const { t } = useTranslation('game');
  const count = plans.reduce((sum, plan) => sum + (plan.overLimit ?? 0), 0);
  if (!count) return null;
  return (
    <Hint>
      {t(($) => $.game.profileMerge.autosavesOver, { count })}
      {autosavesKept < MAX_AUTOSAVE_SLOTS && (
        <>
          {' '}
          {/* Settings shows Autosaves Kept only while Autosave is on. */}
          {autosaveEnabled
            ? <Trans t={t} i18nKey={($) => $.game.profileMerge.autosavesRaise} components={{ strong: <strong /> }} />
            : <Trans t={t} i18nKey={($) => $.game.profileMerge.autosavesTurnOn} components={{ strong: <strong /> }} />}
        </>
      )}
    </Hint>
  );
}

function RunRows({ plans, progress }: { plans: CategoryPlan[]; progress: Record<string, MergeProgress> }) {
  const { t } = useTranslation('game');
  return (
    <ul className="flex flex-col gap-3">
      {plans.filter((plan) => writesOf(plan).length > 0).map((plan) => {
        const at = progress[plan.key];
        const total = at?.total ?? writesOf(plan).length;
        const done = at?.done ?? 0;
        const percent = total ? Math.round((done / total) * 100) : 0;
        return (
          <li key={plan.key} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-medium">{plan.label}</span>
              <Meta>{plan.unit === 'items'
                ? t(($) => $.game.profileMerge.itemsOf, { done, total })
                : t(($) => $.game.profileMerge.sizeOf, { done: formatModelSize(done), total: formatModelSize(total) })}</Meta>
            </div>
            <Progress value={percent} className="h-2" aria-label={t(($) => $.game.profileMerge.merged, { label: plan.label })} />
          </li>
        );
      })}
    </ul>
  );
}

function ResultRows({ results }: { results: CategoryResult[] }) {
  const { t } = useTranslation('game');
  const skipped = results.flatMap((result) => result.skipped.map((item) => ({ ...item, category: result.label })));
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y rounded-md border">
        {results.filter((result) => result.added + result.replaced + result.kept + result.skipped.length > 0).map((result) => (
          <li key={result.key} className="flex items-baseline justify-between gap-4 px-3 py-2">
            <span className="font-medium">{result.label}</span>
            <Meta>
              {counts(t, [
                [result.added, (count) => t(($) => $.game.profileMerge.added, { count })],
                [result.replaced, (count) => t(($) => $.game.profileMerge.replaced, { count })],
                [result.kept, (count) => t(($) => $.game.profileMerge.kept, { count })],
                [result.skipped.length, (count) => t(($) => $.game.profileMerge.notMerged, { count })],
              ])}
            </Meta>
          </li>
        ))}
      </ul>
      {skipped.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Hint>{t(($) => $.game.profileMerge.notMergedHeading)}</Hint>
          <ScrollArea className="max-h-40 rounded-md border">
            <ul className="flex flex-col gap-1 p-3">
              {skipped.map((item, index) => (
                <li key={`${item.category}-${index}`} className="text-label">
                  <span className="font-medium">{item.label}</span>{' '}
                  <Meta>{t(($) => $.game.profileMerge.skipReason, { category: item.category, reason: item.reason })}</Meta>
                </li>
              ))}
            </ul>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

interface StepParts {
  title: string;
  description: string;
  body: ReactNode;
  footer: ReactNode;
}

/** Each step's title, description, body and buttons. */
function stepParts(t: TFunction<'game'>, view: ProfileMergeView, handlers: Omit<ProfileMergeDialogProps, 'view'>): StepParts {
  const { onMerge, onNotNow, onDecline, onDone, onRestart, autosaveEnabled, autosavesKept } = handlers;
  switch (view.step) {
    case 'offer':
      return {
        title: t(($) => $.game.profileMerge.offerTitle),
        description: t(($) => $.game.profileMerge.offerDescription),
        body: (
          <div className="flex flex-col gap-3">
            <OfferRows plans={view.plans} />
            <AutosavesOverLimit plans={view.plans} autosaveEnabled={autosaveEnabled} autosavesKept={autosavesKept} />
          </div>
        ),
        footer: (
          <DialogFooter>
            <Button variant="ghost" className="sm:mr-auto" onClick={onDecline}>
              {t(($) => $.game.profileMerge.dontMerge)}
            </Button>
            <Button variant="outline" onClick={onNotNow}>
              {t(($) => $.game.profileMerge.notNow)}
            </Button>
            <Button onClick={onMerge}>{t(($) => $.game.profileMerge.merge)}</Button>
          </DialogFooter>
        ),
      };
    case 'run':
      return {
        title: t(($) => $.game.profileMerge.runTitle),
        description: t(($) => $.game.profileMerge.runDescription),
        body: <RunRows plans={view.plans} progress={view.progress} />,
        footer: null,
      };
    case 'result': {
      const needsRestart = !!onRestart && !view.error && copiedSettings(view.results);
      return {
        title: view.error ? t(($) => $.game.profileMerge.stoppedTitle) : t(($) => $.game.profileMerge.finishedTitle),
        description: view.error
          ? t(($) => $.game.profileMerge.stopped, { error: view.error })
          : needsRestart
            ? t(($) => $.game.profileMerge.mergedRestart)
            : t(($) => $.game.profileMerge.mergedDone),
        body: <ResultRows results={view.results} />,
        footer: (
          <DialogFooter>
            {needsRestart ? (
              <>
                <Button variant="outline" onClick={onDone}>{t(($) => $.game.profileMerge.done)}</Button>
                <Button onClick={onRestart}>{t(($) => $.game.profileMerge.restart)}</Button>
              </>
            ) : (
              <Button onClick={onDone}>{t(($) => $.game.profileMerge.done)}</Button>
            )}
          </DialogFooter>
        ),
      };
    }
  }
}

/** The offer, the locked run, and the result of merging the AppData profile into the folder's profile. */
export function ProfileMergeDialog({ view, ...handlers }: ProfileMergeDialogProps) {
  const { t } = useTranslation('game');
  const running = view?.step === 'run';
  const parts = view ? stepParts(t, view, handlers) : null;
  const handleOpenChange = (open: boolean) => {
    if (open || !view || running) return;
    if (view.step === 'offer') handlers.onNotNow();
    else handlers.onDone();
  };
  const blockWhileRunning = (event: Event) => {
    if (running) event.preventDefault();
  };

  return (
    <Dialog open={!!view} onOpenChange={handleOpenChange}>
      <DialogContent
        surface="profileMerge"
        className="sm:max-w-lg"
        hideClose={running}
        onEscapeKeyDown={blockWhileRunning}
        onInteractOutside={blockWhileRunning}
        data-merge-step={view?.step}
      >
        <SurfaceTab ledger="profileMerge" tab={view?.step} />
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderInput className="h-4 w-4" />
            {parts?.title}
          </DialogTitle>
          <DialogDescription>{parts?.description}</DialogDescription>
        </DialogHeader>

        <div className="py-2">{parts?.body}</div>

        {parts?.footer}
      </DialogContent>
    </Dialog>
  );
}
