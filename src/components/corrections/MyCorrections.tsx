import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useMountedRef } from '@/lib/useMountedRef';
import CorrectionService from '@/services/CorrectionService';
import type { CorrectionStatus, OwnCorrection } from '@/types';
import { messageOf, useCorrectionAccess, type CorrectionAccessOptions } from '@/components/corrections/correctionAccess';
import { CorrectionAccessStep } from '@/components/corrections/CorrectionAccessStep';
import { CorrectionEntryText, stringId } from '@/components/corrections/CorrectionEntryText';

/** The five outcomes a person sees. Withdrawn corrections never arrive. */
type ShownStatus = Exclude<CorrectionStatus, 'withdrawn'>;

const isShown = (status: CorrectionStatus): status is ShownStatus => status !== 'withdrawn';

/** One label per status, in a badge of one width. Staff also sees withdrawn corrections. */
export function StatusBadge({ status }: { status: CorrectionStatus }) {
  const { t } = useTranslation('shared');
  const label = (() => {
    switch (status) {
      case 'pending': return t(($) => $.shared.corrections.mine.status.pending);
      case 'accepted': return t(($) => $.shared.corrections.mine.status.accepted);
      case 'declined': return t(($) => $.shared.corrections.mine.status.declined);
      case 'shipped': return t(($) => $.shared.corrections.mine.status.shipped);
      case 'closed': return t(($) => $.shared.corrections.mine.status.closed);
      case 'withdrawn': return t(($) => $.shared.corrections.mine.status.withdrawn);
    }
  })();
  return (
    <Badge
      variant={status === 'declined' ? 'destructive' : status === 'accepted' || status === 'shipped' ? 'secondary' : 'outline'}
      className="w-28 shrink-0 justify-center whitespace-nowrap"
    >
      {label}
    </Badge>
  );
}

/** The line under a decided correction: the reviewer's reason, the release, or why it closed. */
function DecisionLine({ correction }: { correction: OwnCorrection }) {
  const { t } = useTranslation('shared');
  if (correction.status === 'declined') {
    // A decline always carries a reason; an accept of another text carries one only when the reviewer gave it.
    return correction.reason
      ? <p className="text-meta">{t(($) => $.shared.corrections.mine.reason, { reason: correction.reason })}</p>
      : <p className="text-meta text-muted-foreground">{t(($) => $.shared.corrections.mine.otherAccepted)}</p>;
  }
  const edited = (correction.status === 'accepted' || correction.status === 'shipped') && correction.editedFrom && (
    <p className="text-meta text-muted-foreground">
      {t(($) => $.shared.corrections.mine.edited)} <CorrectionEntryText entry={correction.editedFrom} />
    </p>
  );
  if (correction.status === 'shipped' && correction.shippedRelease) {
    return (
      <>
        {edited}
        <p className="text-meta text-muted-foreground">{t(($) => $.shared.corrections.mine.release, { release: correction.shippedRelease })}</p>
      </>
    );
  }
  if (edited) return edited;
  if (correction.status === 'closed') {
    const reason = correction.closedReason === 'text-removed'
      ? t(($) => $.shared.corrections.mine.closedTextRemoved)
      : correction.closedReason === 'blocked'
        ? t(($) => $.shared.corrections.mine.closedBlocked)
        : null;
    return reason ? <p className="text-meta text-muted-foreground">{reason}</p> : null;
  }
  return null;
}

/** The account's choice to show its username in the credits. Off until the person turns it on. */
function CreditChoice() {
  const { t } = useTranslation('shared');
  const mounted = useMountedRef();
  const [show, setShow] = useState<boolean | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    CorrectionService.creditChoice().then(
      (held) => { if (mounted.current) setShow(held); },
      (failure: unknown) => { if (mounted.current) setError(messageOf(failure)); },
    );
  }, [mounted]);

  const change = async (next: boolean) => {
    setWorking(true);
    setError(null);
    try {
      const held = await CorrectionService.setCreditChoice(next);
      if (mounted.current) setShow(held);
    } catch (failure) {
      if (mounted.current) setError(messageOf(failure));
    } finally {
      if (mounted.current) setWorking(false);
    }
  };

  return (
    <div data-credit-choice className="space-y-1 rounded-md border p-3">
      <div className="flex items-center gap-2">
        <Checkbox id="corrections-credit-choice" checked={show === true} disabled={show === null || working}
          onCheckedChange={(checked) => void change(checked === true)} />
        <Label htmlFor="corrections-credit-choice">{t(($) => $.shared.corrections.mine.credit.label)}</Label>
      </div>
      {/* A refusal takes the hint's line, so the list below never moves. */}
      {error
        ? <p role="alert" className="text-meta text-destructive">{error}</p>
        : <p className="text-meta text-muted-foreground">{t(($) => $.shared.corrections.mine.credit.hint)}</p>}
    </div>
  );
}

/** The person's corrections, newest first, each with its outcome. A pending one can be withdrawn. */
export function MyCorrections({ accessOptions }: { accessOptions: CorrectionAccessOptions }) {
  const { t } = useTranslation('shared');
  const access = useCorrectionAccess(accessOptions);
  const mounted = useMountedRef();
  const [corrections, setCorrections] = useState<OwnCorrection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<OwnCorrection | null>(null);
  const { run } = access;

  const load = useCallback(() => {
    setError(null);
    run('mine', async () => {
      const list = await CorrectionService.mine();
      if (mounted.current) setCorrections(list.filter((item) => item.status !== 'withdrawn'));
    }, (failure) => setError(messageOf(failure)));
  }, [run, mounted]);

  useEffect(() => { load(); }, [load]);

  const withdraw = (correction: OwnCorrection) => {
    run('withdraw', async () => {
      await CorrectionService.withdraw(correction.id);
      if (mounted.current) setCorrections((held) => held && held.filter((item) => item.id !== correction.id));
    }, (failure) => setError(messageOf(failure)));
  };

  if (access.step) return <div className="p-4"><CorrectionAccessStep access={access} /></div>;

  const failure = error ?? access.error;
  // The credits list holds only names with an accepted correction, so the choice waits for the first one.
  const credited = corrections?.some((item) => item.status === 'accepted' || item.status === 'shipped') ?? false;

  return (
    <div data-my-corrections className="space-y-3 p-4">
      {credited && <CreditChoice />}
      {failure && (
        <div className="flex items-center gap-2 text-label">
          <span role="alert" className="text-destructive">{failure}</span>
          <Button type="button" size="xs" variant="outline" onClick={load}>{t(($) => $.shared.corrections.tryAgain)}</Button>
        </div>
      )}
      {corrections === null ? (
        !failure && <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.loading)}</p>
      ) : corrections.length === 0 ? (
        <p className="text-label text-muted-foreground">{t(($) => $.shared.corrections.mine.empty)}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {corrections.map((correction) => (
            <li key={correction.id} data-correction-id={correction.id} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-start sm:gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <CorrectionEntryText entry={correction.proposed} className="text-label" />
                <code className="block truncate text-meta text-muted-foreground">{stringId(correction)}</code>
                <DecisionLine correction={correction} />
              </div>
              {/* Under the text on mobile, beside it from `sm` up. */}
              <div className="flex shrink-0 items-center gap-3 sm:items-start">
                <span className="w-20 text-meta tabular-nums text-muted-foreground sm:text-right">
                  {t(($) => $.shared.corrections.mine.votes, { count: correction.votes })}
                </span>
                <div className="flex w-28 flex-col items-end gap-2">
                  {isShown(correction.status) && <StatusBadge status={correction.status} />}
                  {correction.status === 'pending' && (
                    <Button type="button" size="xs" variant="outline" onClick={() => setWithdrawing(correction)}>
                      {t(($) => $.shared.corrections.mine.withdraw)}
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={withdrawing !== null}
        onOpenChange={(open) => { if (!open) setWithdrawing(null); }}
        title={t(($) => $.shared.corrections.mine.withdrawTitle)}
        description={t(($) => $.shared.corrections.mine.withdrawBody)}
        confirmLabel={t(($) => $.shared.corrections.mine.withdraw)}
        destructive
        onConfirm={() => { if (withdrawing) withdraw(withdrawing); setWithdrawing(null); }}
      />
    </div>
  );
}
