import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import AuthService from '@/services/AuthService';
import { AccountForm, Field } from '../components/AccountForm';
import { SiteLayout } from '../components/SiteLayout';
import { useSiteLocation } from '../router';

type Outcome =
  | { name: 'form' }
  | { name: 'requestAccepted' }
  | { name: 'reset' }
  | { name: 'spentLink'; message: string };

/** Request a password-reset mail, without revealing whether the named account exists. */
export function ResetPasswordPage() {
  const { t } = useTranslation('site');
  const { search } = useSiteLocation();
  const token = new URLSearchParams(search).get('token');
  const [account, setAccount] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>({ name: 'form' });

  const submit = async () => {
    setError('');
    if (!account.trim()) {
      setError(t(($) => $.site.resetPassword.accountRequired));
      return;
    }

    setBusy(true);
    try {
      await AuthService.requestPasswordReset(account.trim());
      setOutcome({ name: 'requestAccepted' });
    } catch (failure) {
      setError((failure as Error).message || t(($) => $.site.resetPassword.requestFailed));
      setBusy(false);
    }
  };

  const complete = async () => {
    setError('');
    if (!newPassword) {
      setError(t(($) => $.site.resetPassword.newRequired));
      return;
    }

    setBusy(true);
    try {
      const result = await AuthService.resetPassword(token as string, newPassword);
      if (result.reset) setOutcome({ name: 'reset' });
      else setOutcome({ name: 'spentLink', message: result.message });
    } catch (failure) {
      setError((failure as Error).message || t(($) => $.site.resetPassword.resetFailed));
      setBusy(false);
    }
  };

  if (token) {
    if (outcome.name === 'spentLink') {
      return (
        <SiteLayout title={t(($) => $.site.common.linkExpired)}>
          <p role="alert" className="text-body text-muted-foreground">{outcome.message}</p>
          <p className="mt-4 text-helper text-muted-foreground">
            <a className="text-primary hover:underline" href="/reset-password">{t(($) => $.site.resetPassword.requestNewLink)}</a>
          </p>
        </SiteLayout>
      );
    }

    return (
      <SiteLayout title={t(($) => $.site.resetPassword.chooseNew)}>
        {outcome.name === 'reset' ? (
          <>
            <p role="status" className="text-body text-muted-foreground">{t(($) => $.site.resetPassword.done)}</p>
            <p className="mt-4 text-helper text-muted-foreground">
              <Trans
                t={t}
                i18nKey={($) => $.site.resetPassword.signInWithNew}
                components={{ signIn: <a className="text-primary hover:underline" href="/login" /> }}
              />
            </p>
          </>
        ) : (
          <AccountForm
            onSubmit={() => { void complete(); }}
            error={error}
            busy={busy}
            submitLabel={t(($) => $.site.resetPassword.submitNew)}
            busyLabel={t(($) => $.site.resetPassword.resetting)}
            footer={<a className="text-primary hover:underline" href="/login">{t(($) => $.site.common.backToSignIn)}</a>}
          >
            <Field
              id="newPassword"
              label={t(($) => $.site.common.newPassword)}
              type="password"
              autoComplete="new-password"
              autoFocus
              value={newPassword}
              onChange={setNewPassword}
            />
          </AccountForm>
        )}
      </SiteLayout>
    );
  }

  return (
    <SiteLayout title={t(($) => $.site.resetPassword.title)} subtitle={t(($) => $.site.resetPassword.subtitle)}>
      {outcome.name === 'requestAccepted' ? (
        <>
          <p role="status" className="text-body text-muted-foreground">{t(($) => $.site.resetPassword.confirmation)}</p>
          <p className="mt-4 text-helper text-muted-foreground">
            <a className="text-primary hover:underline" href="/login">{t(($) => $.site.common.backToSignIn)}</a>
          </p>
        </>
      ) : (
        <AccountForm
          onSubmit={() => { void submit(); }}
          error={error}
          busy={busy}
          submitLabel={t(($) => $.site.resetPassword.sendLink)}
          busyLabel={t(($) => $.site.common.sending)}
          footer={<a className="text-primary hover:underline" href="/login">{t(($) => $.site.common.backToSignIn)}</a>}
        >
          <Field
            id="account"
            label={t(($) => $.site.common.usernameOrEmail)}
            autoComplete="username"
            autoFocus
            value={account}
            onChange={setAccount}
          />
        </AccountForm>
      )}
    </SiteLayout>
  );
}
