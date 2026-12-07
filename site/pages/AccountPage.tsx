import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/ui/typography';
import { DeleteAccountDialog } from '@/components/menu/DeleteAccountDialog';
import { ProfileAvatarEditor } from '@/components/menu/ProfileAvatarEditor';
import { PatreonSection, type PatreonReturn } from '@/components/PatreonSection';
import AuthService, { emailMarkerOf, type EmailNoticeReason } from '@/services/AuthService';
import { EmailMarkerNotice, QUESTIONS_BOARD_PATH } from '@/components/EmailMarkerNotice';
import { useMountedRef } from '@/lib/useMountedRef';
import { useEmailRecheck } from '@/lib/useEmailRecheck';
import { Field } from '../components/AccountForm';
import { AllowanceSection } from '../components/AllowanceSection';
import { NoteLine, type Note } from '../components/NoteLine';
import { SiteLayout } from '../components/SiteLayout';
import { leaveTo } from '../leaveSite';
import { signInTo } from '../nextPath';

/** What Patreon's callback redirect put in the address, or null when the reader did not just come back from it. */
const readPatreonReturn = (): PatreonReturn | null => {
  const query = new URLSearchParams(window.location.search);
  const result = query.get('patreon');

  return result ? { result, token: query.get('token') } : null;
};

/** Where a reader with no session goes, and what brings them back here afterwards. */
const signInPath = () => signInTo(`/account${window.location.search}`);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-title font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** The reader's own face, changed through the same control the game's profile dialog uses. */
function AvatarSection({ username, suspended }: { username: string | null; suspended: boolean }) {
  const { t } = useTranslation('site');
  // Cast because `AuthUser` types everything past `username` as `unknown`; the server sends a string.
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    (AuthService.getCurrentUser()?.avatarUrl as string | null | undefined) ?? null,
  );
  const [note, setNote] = useState<Note>(null);

  return (
    <Section title={t(($) => $.site.account.profileImage)}>
      {/* The service writes the new URL into the shared user record, so the landing page's header and
          an open `/play/` both pick it up without being told. */}
      <ProfileAvatarEditor
        username={username}
        avatarUrl={avatarUrl}
        onChanged={setAvatarUrl}
        notify={(text, kind) => setNote({ text, kind })}
        disabled={suspended}
      />
      <NoteLine note={note} />
    </Section>
  );
}

/** The address on file and whether it is proven, as the cached account currently says. */
const readEmail = (): { address: string | null; verified: boolean; marker: EmailNoticeReason | null } => {
  const user = AuthService.getCurrentUser();
  return {
    // Cast because `AuthUser` types everything past `username` as `unknown`; the server sends a string
    // or null.
    address: (user?.email as string | null | undefined) ?? null,
    verified: user?.emailVerified === true,
    marker: emailMarkerOf(user),
  };
};
/**
 * The address password reset runs on: what is on file, whether it is proven, and the two ways to move
 * it forward.
 *
 * Setting an address is what asks for the mail, so there is no separate send button — only a resend for
 * one that never arrived.
 */
function EmailSection({ suspended }: { suspended: boolean }) {
  const { t } = useTranslation('site');
  const mounted = useMountedRef();
  const [account, setAccount] = useState(readEmail);
  const [typed, setTyped] = useState(() => readEmail().address ?? '');
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState<'save' | 'resend' | null>(null);

  const { recheckSoon, drop } = useEmailRecheck((fresh) => {
    setAccount({ address: fresh.email, verified: fresh.emailVerified, marker: fresh.emailMarker });
    // The status line or the notice now says what a "sent" note was waiting on.
    if (fresh.emailMarker || fresh.emailVerified) setNote((held) => (held?.kind === 'success' ? null : held));
  });

  // The cached account can predate emails entirely: a session held since before the field existed
  // carries neither the address nor its state, and would render as "none on file" for somebody who has
  // one. One read of the account on arrival settles it.
  useEffect(() => {
    let cancelled = false;

    void AuthService.fetchEmailState().then((fresh) => {
      // Null is a read that could not answer. The cached account is still on screen, and every write
      // below answers for itself, so there is nothing to say.
      if (cancelled || !fresh) return;

      setAccount({ address: fresh.email, verified: fresh.emailVerified, marker: fresh.emailMarker });
      // Only fills an untouched box, so a read that lands late cannot overwrite what is being typed.
      setTyped((held) => held || fresh.email || '');
    });

    return () => { cancelled = true; };
  }, []);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setNote(null);

    const address = typed.trim();
    if (!address) {
      setNote({ kind: 'error', text: t(($) => $.site.account.email.enterEmail) });
      return;
    }
    if (!AuthService.isValidEmail(address)) {
      setNote({ kind: 'error', text: t(($) => $.site.common.enterValidEmail) });
      return;
    }

    setBusy('save');
    try {
      const { emailVerified, mailSent, undeliverable } = await AuthService.setEmail(address);
      if (!mounted.current) return;
      // A read that started before this answer holds the account as it was.
      drop();
      if (mailSent) recheckSoon();
      // Read back from the adopted account rather than from what was typed: the server decides what is
      // stored, and this section is what the rest of the page believes about it.
      setAccount({ ...readEmail(), ...(undeliverable && { verified: false, marker: undeliverable }) });

      // The notice says it all for a marked address.
      if (undeliverable) return;
      if (emailVerified) {
        setNote({ kind: 'success', text: t(($) => $.site.account.email.alreadySavedVerified) });
      } else if (mailSent) {
        setNote({ kind: 'success', text: t(($) => $.site.account.email.sentTo, { address }) });
      } else {
        // Saved either way, so the sentence says so before it says what failed.
        setNote({ kind: 'error', text: t(($) => $.site.account.email.savedNotSent) });
      }
    } catch (failure) {
      if (!mounted.current) return;
      setNote({ kind: 'error', text: (failure as Error).message || t(($) => $.site.account.email.saveFailed) });
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const resend = async () => {
    setNote(null);
    setBusy('resend');
    try {
      const { emailVerified, mailSent, undeliverable } = await AuthService.resendVerification();
      if (!mounted.current) return;
      drop();
      if (mailSent) recheckSoon();
      setAccount((held) => ({ ...held, verified: emailVerified, marker: undeliverable ?? held.marker }));

      if (undeliverable) return;
      if (emailVerified) {
        setNote({ kind: 'success', text: t(($) => $.site.account.email.alreadyVerified) });
      } else if (mailSent) {
        setNote({ kind: 'success', text: t(($) => $.site.verification.sent) });
      } else {
        setNote({ kind: 'error', text: t(($) => $.site.verification.notSent) });
      }
    } catch (failure) {
      if (!mounted.current) return;
      setNote({ kind: 'error', text: (failure as Error).message || t(($) => $.site.verification.sendFailed) });
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  return (
    <Section title={t(($) => $.site.account.email.title)}>
      {/* Not a live region: what changes here is announced by the note under the control, and a second
          region saying the same thing twice is worse than none. */}
      <p className="text-helper text-muted-foreground">
        {account.address ? (
          <>
            <Trans
              t={t}
              i18nKey={($) => $.site.account.email.onFile}
              components={{ value: <span className="text-foreground">{account.address}</span> }}
            />{' '}
            {account.marker
              ? t(($) => $.site.account.email.notVerified)
              : account.verified ? t(($) => $.site.account.email.verified) : t(($) => $.site.account.email.notVerifiedYet)}
          </>
        ) : (
          t(($) => $.site.account.email.none)
        )}
      </p>

      {account.address && account.marker && (
        <EmailMarkerNotice
          reason={account.marker}
          feedback={(text) => <a className="text-primary hover:underline" href={QUESTIONS_BOARD_PATH}>{text}</a>}
        />
      )}

      {suspended && (
        <Hint>{t(($) => $.site.account.email.suspended)}</Hint>
      )}

      <form onSubmit={(event) => { void save(event); }} noValidate className="space-y-4">
        <Field
          id="email"
          label={t(($) => $.site.account.email.label)}
          type="email"
          autoComplete="email"
          disabled={suspended}
          hint={t(($) => $.site.account.email.hint)}
          value={typed}
          onChange={setTyped}
        />
        <NoteLine note={note} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy !== null || suspended}>
            {busy === 'save' ? t(($) => $.site.common.saving) : t(($) => $.site.account.email.save)}
          </Button>
          {/* Only where it can do something: there is an address, it is still unproven, and it gets mail. */}
          {account.address && !account.verified && !account.marker && (
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null || suspended}
              onClick={() => { void resend(); }}
            >
              {busy === 'resend' ? t(($) => $.site.common.sending) : t(($) => $.site.account.email.resend)}
            </Button>
          )}
        </div>
      </form>
    </Section>
  );
}

function PasswordSection({ suspended }: { suspended: boolean }) {
  const { t } = useTranslation('site');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setNote(null);

    if (!current || !next) {
      setNote({ kind: 'error', text: t(($) => $.site.account.password.enterBoth) });
      return;
    }

    setBusy(true);
    try {
      await AuthService.changePassword(current, next);
      // Emptied on success only: a refusal leaves what they typed so they can fix one box of it.
      setCurrent('');
      setNext('');
      setNote({ kind: 'success', text: t(($) => $.site.account.password.changed) });
    } catch (failure) {
      setNote({ kind: 'error', text: (failure as Error).message || t(($) => $.site.account.password.changeFailed) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t(($) => $.site.account.password.title)}>
      {/* Said before the boxes rather than after a submit: the server refuses this write, and finding
          that out by filling the form in and being turned away is the worse way to learn it. */}
      {suspended && (
        <Hint>{t(($) => $.site.account.password.suspended)}</Hint>
      )}

      <form onSubmit={(event) => { void submit(event); }} noValidate className="space-y-4">
        <Field
          id="currentPassword"
          label={t(($) => $.site.account.password.current)}
          type="password"
          autoComplete="current-password"
          disabled={suspended}
          value={current}
          onChange={setCurrent}
        />
        <Field
          id="newPassword"
          label={t(($) => $.site.common.newPassword)}
          type="password"
          autoComplete="new-password"
          disabled={suspended}
          value={next}
          onChange={setNext}
        />
        <NoteLine note={note} />
        <Button type="submit" disabled={busy || suspended}>
          {busy ? t(($) => $.site.account.password.updating) : t(($) => $.site.account.password.update)}
        </Button>
      </form>
    </Section>
  );
}

/**
 * The way out.
 *
 * The dialog is the game's, so the seven days, the choice about published work and the password step
 * are one implementation rather than two that have to be kept saying the same thing.
 */
function DeleteSection({ suspended, open, onOpenChange }: {
  suspended: boolean;
  open: boolean;
  /** Held above, because a deletion in flight is what stops the page leaving on its own session ending. */
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation('site');
  const close = () => {
    onOpenChange(false);
    // The request ends the session as it goes out, so by the time the reader closes the confirmation
    // there is nothing on this page for them. Checked rather than assumed: they may have backed out.
    if (!AuthService.isAuthenticated()) leaveTo('/');
  };

  return (
    <Section title={t(($) => $.site.account.delete.title)}>
      <Hint>{t(($) => $.site.account.delete.hint)}</Hint>
      {/* Offered to a suspended account too: the flow's first step is where it learns the team does
          this one, rather than a control that is missing without explanation. */}
      <Button variant="destructive" onClick={() => onOpenChange(true)}>{t(($) => $.site.account.delete.button)}</Button>
      <DeleteAccountDialog open={open} onClose={close} suspended={suspended} />
    </Section>
  );
}

/**
 * `formamorph.ai/account` — the picture, the password and the door out, for a player who would rather
 * not open the game to reach them.
 *
 * Everything here writes through the same service the game writes through, into the same keys on the
 * same origin, so a change made on either side is the other side's next read.
 */
export function AccountPage() {
  const { t } = useTranslation('site');
  // Read once, on arrival, and not again. A session that ends while the page is open is a sign-out or
  // a deletion, and neither belongs at the sign-in page — signing in is what calls a deletion off.
  const [arrivedSignedIn] = useState(() => AuthService.isAuthenticated());
  const user = AuthService.getCurrentUser();
  // A suspended account can sign in and read, but the server refuses every write it could make here.
  const suspended = user?.status === 'suspended';
  const [deleting, setDeleting] = useState(false);
  // Read once on arrival: the query is cleared below, and the confirm token is spent on its first use.
  const [patreonReturn] = useState(readPatreonReturn);

  useEffect(() => {
    // A signed-out reader keeps the query through sign-in, so the confirm token survives it.
    if (!arrivedSignedIn) leaveTo(signInPath());
  }, [arrivedSignedIn]);

  useEffect(() => {
    if (arrivedSignedIn && patreonReturn) window.history.replaceState(null, '', window.location.pathname);
  }, [arrivedSignedIn, patreonReturn]);

  // A sign-out in another tab arrives through the shared keys, and this page is then somebody else's.
  // The reader's own deletion ends the session too, but that flow is still on screen saying when the
  // account goes, so it sends itself away when they close it rather than being pulled out from under.
  useEffect(() => {
    if (deleting) return;

    return AuthService.onSessionEnded(() => leaveTo('/'));
  }, [deleting]);

  if (!arrivedSignedIn) {
    return (
      <SiteLayout title={t(($) => $.site.account.title)}>
        <p className="text-body text-muted-foreground">{t(($) => $.site.common.takingToSignIn)}</p>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout title={t(($) => $.site.account.title)} subtitle={t(($) => $.site.account.subtitle)}>
      {suspended && (
        <div className="mb-6 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden />
          <div className="text-label">
            <p className="font-bold text-destructive">{t(($) => $.site.account.suspendedTitle)}</p>
            <p className="text-muted-foreground">{t(($) => $.site.account.suspendedBody)}</p>
          </div>
        </div>
      )}

      <div className="space-y-8">
        <AvatarSection username={user?.username ?? null} suspended={suspended} />
        <EmailSection suspended={suspended} />
        <PatreonSection openAuthorize={leaveTo} returned={patreonReturn} suspended={suspended} />
        <Section title="Formamorph AI">
          <AllowanceSection />
        </Section>
        <PasswordSection suspended={suspended} />
        <DeleteSection suspended={suspended} open={deleting} onOpenChange={setDeleting} />
      </div>
    </SiteLayout>
  );
}
