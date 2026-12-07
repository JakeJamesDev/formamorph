import { useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import AuthService from '@/services/AuthService';
import { EmailMarkerLines, QUESTIONS_BOARD_PATH } from '@/components/EmailMarkerNotice';
import { NoteLine, type Note } from '../components/NoteLine';
import { SiteLayout } from '../components/SiteLayout';
import { useSiteLocation } from '../router';
import { signInTo } from '../nextPath';

/** Where a reader with no session goes to ask for a fresh mail. */
const SIGN_IN = signInTo('/account');

/** What the page knows so far. The two refusals are separate because only one of them is worth
 *  offering a fresh mail for: a link the server refused is spent, and a request that never reached an
 *  answer may still work on the next try. */
type Stage =
  | { name: 'checking' }
  | { name: 'verified'; email: string | null }
  | { name: 'spent'; message: string }
  // A link with no token reads as a spent one.
  | { name: 'missingToken' }
  | { name: 'undeliverable' }
  | { name: 'failed'; message: string };

/**
 * The way forward from a spent link: ask for another mail.
 *
 * Asking needs a session, and the link is often opened on a device that holds none — a mail read on a
 * phone, an account signed in on a desktop. So the signed-out reader is sent to sign in first, landing
 * on the account page where the same button waits.
 */
function ResendPath() {
  const { t } = useTranslation('site');
  // Read once. A sign-in happening in another tab while this page sits open does not change what this
  // reader was told to do, and swapping the control under them would.
  const [signedIn] = useState(() => AuthService.isAuthenticated());
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);

  if (!signedIn) {
    return (
      <p className="text-helper text-muted-foreground">
        <Trans
          t={t}
          i18nKey={($) => $.site.verifyEmail.signInToSend}
          components={{ signIn: <a className="text-primary hover:underline" href={SIGN_IN} /> }}
        />
      </p>
    );
  }

  const resend = async () => {
    setNote(null);
    setBusy(true);
    try {
      const { emailVerified, mailSent } = await AuthService.resendVerification();

      if (emailVerified) {
        setNote({ kind: 'success', text: t(($) => $.site.verifyEmail.alreadyVerified) });
      } else if (mailSent) {
        setNote({ kind: 'success', text: t(($) => $.site.verification.sent) });
      } else {
        setNote({ kind: 'error', text: t(($) => $.site.verification.notSent) });
      }
    } catch (failure) {
      setNote({ kind: 'error', text: (failure as Error).message || t(($) => $.site.verification.sendFailed) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <Button disabled={busy} onClick={() => { void resend(); }}>
        {busy ? t(($) => $.site.common.sending) : t(($) => $.site.verifyEmail.sendNewLink)}
      </Button>
      <NoteLine note={note} />
    </div>
  );
}

/**
 * `formamorph.ai/verify-email` — where the link in the verification mail lands.
 *
 * The token in the address bar is the whole credential, so the page works without a session: whoever
 * opened the mail proved the address by opening it.
 */
export function VerifyEmailPage() {
  const { t } = useTranslation('site');
  const { search } = useSiteLocation();
  const token = new URLSearchParams(search).get('token');

  const [stage, setStage] = useState<Stage>(() => token
    ? { name: 'checking' }
    : { name: 'missingToken' });

  // The token works once, so a second consume turns a good link into a dead one — and StrictMode runs
  // every effect twice, which is exactly that second consume. Held in a ref rather than in state
  // because it must be true before the next render, not after one.
  const asked = useRef(false);

  useEffect(() => {
    if (!token || asked.current) return;
    asked.current = true;

    // Not guarded against unmount: the guard would have to be per-effect-run, and StrictMode's cleanup
    // of the first run would then throw away the one answer this page ever gets.
    void AuthService.verifyEmail(token).then((result) => {
      if (result.verified) {
        setStage({ name: 'verified', email: result.email });
      } else if (result.undeliverable) {
        setStage({ name: 'undeliverable' });
      } else if (result.spent) {
        setStage({ name: 'spent', message: result.message });
      } else {
        setStage({ name: 'failed', message: result.message });
      }
    });
  }, [token]);

  if (stage.name === 'checking') {
    return (
      <SiteLayout title={t(($) => $.site.verifyEmail.title)}>
        <p role="status" className="text-body text-muted-foreground">{t(($) => $.site.verifyEmail.checkingLink)}</p>
      </SiteLayout>
    );
  }

  if (stage.name === 'verified') {
    return (
      <SiteLayout title={t(($) => $.site.verifyEmail.verifiedTitle)} subtitle={t(($) => $.site.verifyEmail.verifiedSubtitle)}>
        <p role="status" className="text-body text-muted-foreground">
          {stage.email
            ? (
              <Trans
                t={t}
                i18nKey={($) => $.site.verifyEmail.confirmedNamed}
                components={{ email: <span className="text-foreground">{stage.email}</span> }}
              />
            )
            : t(($) => $.site.verifyEmail.confirmed)}
        </p>
        <p className="mt-4 text-helper text-muted-foreground">
          <a className="text-primary hover:underline" href="/account">{t(($) => $.site.verifyEmail.yourAccount)}</a>
          {' · '}
          <a className="text-primary hover:underline" href="/play/">{t(($) => $.site.verifyEmail.play)}</a>
        </p>
      </SiteLayout>
    );
  }

  // A fresh link would go to the same address, so the way out is another address or staff.
  if (stage.name === 'undeliverable') {
    return (
      <SiteLayout title={t(($) => $.site.verifyEmail.unreachableTitle)}>
        <div role="alert" className="space-y-4 text-body text-muted-foreground">
          <EmailMarkerLines
            reason="unknown"
            feedback={(text) => <a className="text-primary hover:underline" href={QUESTIONS_BOARD_PATH}>{text}</a>}
            account={(text) => <a className="text-primary hover:underline" href="/account">{text}</a>}
          />
        </div>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout title={stage.name === 'failed' ? t(($) => $.site.verifyEmail.wentWrong) : t(($) => $.site.common.linkExpired)}>
      <div className="space-y-4">
        <p role="alert" className="text-body text-muted-foreground">
          {stage.name === 'missingToken' ? t(($) => $.site.verifyEmail.missingCode) : stage.message}
        </p>
        {/* A fresh mail fixes a spent link. It does not fix a server that never answered, so that case
            is told to try the same link again instead of being sent to spend a mail on nothing. */}
        {stage.name !== 'failed' ? (
          <ResendPath />
        ) : (
          <p className="text-helper text-muted-foreground">
            {t(($) => $.site.verifyEmail.tryLinkAgain)}
          </p>
        )}
      </div>
    </SiteLayout>
  );
}
