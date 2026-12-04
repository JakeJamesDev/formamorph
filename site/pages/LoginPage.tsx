import { useState } from 'react';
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
      setError((failure as Error).message || 'Failed to record your content-warning answer');
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError('');

    if (!username || !password) {
      setError('Enter your username or email, and your password');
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
      setError((failure as Error).message || 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SiteLayout title="Sign In" subtitle="Your Formamorph account works here and in the game.">
      <AccountForm
        onSubmit={() => {
          if (pendingCompletion) void persistAnswer(pendingCompletion);
          else void submit();
        }}
        error={error}
        busy={busy}
        submitLabel={pendingCompletion ? 'Retry' : 'Sign In'}
        busyLabel={pendingCompletion ? 'Saving…' : 'Signing In…'}
        footer={<>
          No account yet?{' '}
          <a
            className="text-primary hover:underline"
            href={withAgeGateAuthentication(`/register${carry}`, authenticationFlow)}
            onClick={continueAuthentication}
          >Create one</a>
        </>}
      >
        <Field
          id="username"
          label="Username or Email"
          autoComplete="username"
          inputProps={USERNAME_INPUT_PROPS}
          autoFocus
          value={username}
          onChange={setUsername}
        />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <p className="text-right text-helper">
          <a className="text-primary hover:underline" href="/reset-password">Forgot password?</a>
        </p>
      </AccountForm>
    </SiteLayout>
  );
}
