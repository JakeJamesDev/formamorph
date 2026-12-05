import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Hint, Meta } from '@/components/ui/typography';
import { cn } from '@/lib/utils';
import { supporterTenure } from '@/lib/supporterFlair';
import { useTierName } from '@/lib/tierNames';
import { useMountedRef } from '@/lib/useMountedRef';
import { PatreonError, PatreonService, type PatreonStatus } from '@/services/PatreonService';

/** The project's Patreon page. */
export const PATREON_PAGE_URL = 'https://www.patreon.com/JakeJamesNSFW';

/** The Supporters wall. Absolute, so the app's Settings tab reaches it too. */
export const SUPPORTERS_WALL_URL = 'https://formamorph.ai/supporters';

/** What the server's callback redirect carried back: the `patreon` result and, for `confirm`, its one-shot token. */
export interface PatreonReturn {
  result: string;
  token: string | null;
}

/** The redirect results that carry their own message. */
type ReturnMessage = 'taken' | 'denied' | 'expired' | 'failed';
const returnMessages: readonly ReturnMessage[] = ['taken', 'denied', 'expired', 'failed'];
const isReturnMessage = (result: string): result is ReturnMessage => (returnMessages as readonly string[]).includes(result);

/** The result a `confirm` without a token reads as. */
const expiredResult: ReturnMessage = 'expired';

/** The section's sentence for a redirect result. */
const returnMessage = (result: ReturnMessage): string => {
  switch (result) {
    case 'taken': return i18n.t(($) => $.shared.patreonSection.taken);
    case 'denied': return i18n.t(($) => $.shared.patreonSection.denied);
    case 'expired': return i18n.t(($) => $.shared.patreonSection.expired);
    case 'failed': return i18n.t(($) => $.shared.patreonSection.failed);
  }
};

type Notice = { kind: 'success' | 'error'; text: string } | null;

/** The message of a caught error, or `fallback` when it carries none. */
const errorText = (failure: unknown, fallback: string): string =>
  failure instanceof Error && failure.message ? failure.message : fallback;

/** What a failed confirm says. The two codes the server uses for a refused or taken link get this section's own copy. */
const confirmFailure = (failure: unknown): string => {
  if (failure instanceof PatreonError && failure.code === 'PATREON_TAKEN') return returnMessage('taken');
  if (failure instanceof PatreonError && failure.code === 'PATREON_CONFIRM_REFUSED') return returnMessage('expired');
  return failure instanceof PatreonError ? failure.message : returnMessage('failed');
};

/** The notice a redirect result states without a call, or null when the result needs one or is unknown. */
const patreonReturnNotice = (result: string): Notice =>
  isReturnMessage(result) ? { kind: 'error', text: returnMessage(result) } : null;

interface PatreonSectionProps {
  /** Sends the browser to Patreon's approval page. The site navigates; the app opens the system browser. */
  openAuthorize: (url: string) => void;
  /** What the callback redirect carried, read once by the page. */
  returned?: PatreonReturn | null;
  /** A suspended account can read its status, but the server refuses every write. */
  suspended?: boolean;
  /** Reads the status again when the window gets focus or becomes visible. For the app, where the link finishes in another window. */
  refreshOnFocus?: boolean;
  className?: string;
}

/**
 * The Patreon link: its status, the Show Supporter Flair toggle, and Unlink.
 *
 * One component for the site's account page and the app's Settings tab. It talks to the account service
 * only, so it stays inside the site bundle boundary.
 */
export function PatreonSection({ openAuthorize, returned = null, suspended = false, refreshOnFocus = false, className }: PatreonSectionProps) {
  const mounted = useMountedRef();
  const tierNameOf = useTierName();
  const { t } = useTranslation('shared');
  // `undefined` while the first read is out, `null` when it failed.
  const [status, setStatus] = useState<PatreonStatus | null | undefined>(undefined);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingUnlink, setConfirmingUnlink] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // The confirm token is spent on any attempt, so each read runs once even when StrictMode re-runs effects.
  const ran = useRef(-1);
  // Read by the focus listener, so a refresh never starts on top of a write in flight.
  const busyRef = useRef(false);
  busyRef.current = busy;
  // Counts status reads and writes; only the newest one may set the status.
  const latest = useRef(0);

  useEffect(() => {
    if (ran.current === attempt) return;
    ran.current = attempt;

    const settle = async () => {
      // Only the arrival read uses the redirect; a retry reads the status.
      const arrival = attempt === 0 ? returned : null;
      const held = arrival?.result === 'confirm' && arrival.token ? arrival.token : null;
      // A `confirm` with no token cannot finish a link, so it reads as an expired request.
      const stated = arrival ? patreonReturnNotice(arrival.result === 'confirm' && !held ? expiredResult : arrival.result) : null;

      const mine = ++latest.current;
      try {
        const next = held ? await PatreonService.confirm(held) : await PatreonService.getStatus();
        if (!mounted.current) return;
        if (mine === latest.current) setStatus(next);
        if (held) setNotice({ kind: 'success', text: i18n.t(($) => $.shared.patreonSection.linked) });
        // A `taken`, `denied`, `expired` or `failed` redirect stored no link; its message still applies.
        if (stated) setNotice(stated);
      } catch (failure) {
        if (!mounted.current) return;
        if (!held) {
          // A newer read or write owns the status now; its answer stands.
          if (mine !== latest.current) return;
          setStatus(null);
          setNotice({ kind: 'error', text: errorText(failure, i18n.t(($) => $.shared.patreonSection.couldNotReadStatus)) });
          return;
        }

        // The token is spent, so a retry cannot confirm. Show the account as it stands, with the reason.
        setNotice({ kind: 'error', text: confirmFailure(failure) });
        try {
          const current = await PatreonService.getStatus();
          if (mounted.current && mine === latest.current) setStatus(current);
        } catch {
          if (mounted.current && mine === latest.current) setStatus(null);
        }
      }
    };

    void settle();
  }, [mounted, returned, attempt]);

  useEffect(() => {
    if (!refreshOnFocus) return;

    const refresh = () => {
      if (document.visibilityState === 'hidden' || busyRef.current) return;
      const mine = ++latest.current;
      PatreonService.getStatus().then(
        (next) => {
          if (!mounted.current || mine !== latest.current) return;
          setStatus(next);
          setNotice(null);
        },
        () => { /* The next focus tries again; the last status stays on screen. */ },
      );
    };

    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refreshOnFocus, mounted]);

  /** Run one write, show its failure on the section, and adopt the status it returns. */
  const write = async (action: () => Promise<PatreonStatus>, failure: string) => {
    setNotice(null);
    setBusy(true);
    const mine = ++latest.current;
    try {
      const next = await action();
      if (mounted.current && mine === latest.current) setStatus(next);
    } catch (error) {
      if (mounted.current) setNotice({ kind: 'error', text: errorText(error, failure) });
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const link = async () => {
    setNotice(null);
    setBusy(true);
    try {
      const url = await PatreonService.startLink();
      if (!mounted.current) return;
      openAuthorize(url);
      // The app stays open beside the browser. The site is leaving for Patreon, so it stays busy.
      if (refreshOnFocus) setBusy(false);
    } catch (error) {
      if (!mounted.current) return;
      setNotice({ kind: 'error', text: errorText(error, t(($) => $.shared.patreonSection.couldNotStartLink)) });
      setBusy(false);
    }
  };

  const unlink = async () => {
    setConfirmingUnlink(false);
    await write(() => PatreonService.unlink(), t(($) => $.shared.patreonSection.couldNotUnlink));
  };

  const become = (
    <a
      href={PATREON_PAGE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="text-label text-primary underline underline-offset-2"
    >
      {t(($) => $.shared.patreonSection.becomeSupporter)}
    </a>
  );

  const wall = (
    <a
      href={SUPPORTERS_WALL_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="text-label text-primary underline underline-offset-2"
    >
      {t(($) => $.shared.patreonSection.seeWall)}
    </a>
  );

  const unlinkButton = (
    <Button variant="outline" disabled={busy || suspended} onClick={() => setConfirmingUnlink(true)}>
      {t(($) => $.shared.patreonSection.unlink)}
    </Button>
  );

  const tenure = status?.linked && status.tier ? supporterTenure(status.since) : null;

  return (
    <section className={cn('space-y-3', className)}>
      <h2 className="text-title font-semibold">Patreon</h2>

      {status === undefined && <Meta as="p">{t(($) => $.shared.patreonSection.checking)}</Meta>}

      {status === null && (
        <Button
          variant="outline"
          onClick={() => { setNotice(null); setStatus(undefined); setAttempt((count) => count + 1); }}
        >
          {t(($) => $.shared.patreonSection.tryAgain)}
        </Button>
      )}

      {status && !status.linked && (
        <>
          <Hint>{t(($) => $.shared.patreonSection.linkHint)}</Hint>
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={busy || suspended} onClick={() => { void link(); }}>
              {busy ? t(($) => $.shared.patreonSection.opening) : t(($) => $.shared.patreonSection.link)}
            </Button>
            {become}
          </div>
          <div>{wall}</div>
        </>
      )}

      {status?.linked && !status.tier && (
        <>
          <p className="text-body">{t(($) => $.shared.patreonSection.notSupporting)}</p>
          <div className="flex flex-wrap items-center gap-3">
            {unlinkButton}
            {become}
          </div>
          <div>{wall}</div>
        </>
      )}

      {status?.linked && status.tier && (
        <>
          <p className="text-body">
            <span className="font-semibold">{tierNameOf(status.tier)}</span>
            {tenure && <span className="text-muted-foreground"> · {t(($) => $.shared.patreonSection.supportingFor, { tenure })}</span>}
          </p>
          <div className="flex items-start gap-2">
            <Checkbox
              id="patreon-show-flair"
              className="mt-0.5"
              checked={status.showFlair}
              disabled={busy || suspended}
              onCheckedChange={(next) => {
                void write(() => PatreonService.setShowFlair(next === true), t(($) => $.shared.patreonSection.couldNotSaveFlair));
              }}
            />
            <div>
              <label htmlFor="patreon-show-flair" className="text-label">{t(($) => $.shared.patreonSection.showFlair)}</label>
              <Hint>{t(($) => $.shared.patreonSection.showFlairHint)}</Hint>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {unlinkButton}
            {wall}
          </div>
        </>
      )}

      {notice && (
        <p
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={cn('text-helper', notice.kind === 'error' ? 'text-destructive' : 'text-muted-foreground')}
        >
          {notice.text}
        </p>
      )}

      <AlertDialog open={confirmingUnlink} onOpenChange={setConfirmingUnlink}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(($) => $.shared.patreonSection.unlinkTitle)}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(($) => $.shared.patreonSection.unlinkDescription)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t(($) => $.shared.buttons.cancel)}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { void unlink(); }}>{t(($) => $.shared.patreonSection.unlink)}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
