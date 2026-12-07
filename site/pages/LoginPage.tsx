import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import AuthService from '@/services/AuthService';
import { USERNAME_INPUT_PROPS } from '@/lib/usernameRule';
import { AccountForm, Field } from '../components/AccountForm';
import { SiteLayout } from '../components/SiteLayout';
import { leaveTo } from '../leaveSite';
import { RENAME_PATH } from '../router';
import { useNextPath } from '../useNextPath';
import { SiteAgeGate } from '../components/SiteAgeGate';
import {
  useAgeGateAuthenticationHandoff,
  useSiteAgeGateAuthentication,
} from '../ageGateAuthenticationContext';
import { recordDeletionCancellation } from '@/lib/deletionCancellation';
import {
  AgeGateAuthenticationChangedError,
  bindAgeGateAuthentication,
  completeAgeGateAuthentication,
  readAgeGateAuthentication,
  withAgeGateAuthentication,
} from '@/lib/ageGateAuthentication';
import type { BoundAgeGateAuthentication } from '@/types';

interface PendingCompletion {
  flow: BoundAgeGateAuthentication;
  deletionCancelled: boolean;
}

/** Sign in on the site, after the age question. */
export function LoginPage() {
  return <SiteAgeGate forAuthentication><LoginForm /></SiteAgeGate>;
}

/** The session it stores is the one `/play/` reads, because both are one origin. */
function LoginForm() {
  const { t } = useTranslation('site');
  const { next, carry } = useNextPath();
  const gate = useSiteAgeGateAuthentication();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // An answer carried in the address wins; one given on this page comes from the gate.
  const [authenticationFlow] = useState(() => readAgeGateAuthentication() ?? gate.flow);
  const keepOwnFlow = useAgeGateAuthenticationHandoff(authenticationFlow);
  const continueAuthentication = () => {
    keepOwnFlow();
    gate.continueAuthentication();
  };
  const [pendingCompletion, setPendingCompletion] = useState<PendingCompletion | null>(null);

  const finish = (deletionCancelled: boolean) => {
    if (deletionCancelled) recordDeletionCancellation();
    // A flagged account owes a rename before anything else works, so it lands there first.
    leaveTo(AuthService.getCurrentUser()?.usernameRename?.required ? RENAME_PATH : next);
  };

  const persistAnswer = async (pending: PendingCompletion) => {
    setBusy(true);
    setError('');
    try {
      await completeAgeGateAuthentication(pending.flow);
      setPendingCompletion(null);
      finish(pending.deletionCancelled);
    } catch (failure) {
      if (failure instanceof AgeGateAuthenticationChangedError) setPendingCompletion(null);
      setError((failure as Error).message || t(($) => $.site.common.contentWarningFailed));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError('');

    if (!username || !password) {
      setError(t(($) => $.site.login.enterBoth));
      return;
    }

    setBusy(true);
    try {
      const result = await AuthService.login(username, password);
      if (!authenticationFlow) {
        finish(result.deletionCancelled);
        return;
      }

      const pending = {
        flow: bindAgeGateAuthentication(authenticationFlow),
        deletionCancelled: result.deletionCancelled,
      };
      setPendingCompletion(pending);
      await persistAnswer(pending);
    } catch (failure) {
      setError((failure as Error).message || t(($) => $.site.login.failed));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SiteLayout title={t(($) => $.site.login.title)} subtitle={t(($) => $.site.login.subtitle)}>
      <AccountForm
        onSubmit={() => {
          if (pendingCompletion) void persistAnswer(pendingCompletion);
          else void submit();
        }}
        error={error}
        busy={busy}
        submitLabel={pendingCompletion ? t(($) => $.site.common.retry) : t(($) => $.site.login.submit)}
        busyLabel={pendingCompletion ? t(($) => $.site.common.saving) : t(($) => $.site.login.signingIn)}
        footer={<Trans
          t={t}
          i18nKey={($) => $.site.login.noAccount}
          components={{
            create: <a
              className="text-primary hover:underline"
              href={withAgeGateAuthentication(`/register${carry}`, authenticationFlow)}
              onClick={continueAuthentication}
            />,
          }}
        />}
      >
        <Field
          id="username"
          label={t(($) => $.site.common.usernameOrEmail)}
          autoComplete="username"
          inputProps={USERNAME_INPUT_PROPS}
          autoFocus
          value={username}
          onChange={setUsername}
        />
        <Field
          id="password"
          label={t(($) => $.site.common.password)}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <p className="text-right text-helper">
          <a className="text-primary hover:underline" href="/reset-password">{t(($) => $.site.login.forgot)}</a>
        </p>
      </AccountForm>
    </SiteLayout>
  );
}
