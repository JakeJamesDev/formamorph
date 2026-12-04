import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import AuthService from '@/services/AuthService';
import { USERNAME_INPUT_PROPS, USERNAME_RULE_HELP, checkUsername } from '@/lib/usernameRule';
import PolicyService from '@/services/PolicyService';
import type { PublicPrivacyPolicy } from '@/types';
import { AccountForm, Field } from '../components/AccountForm';
import { SiteMarkdown } from '../components/SiteMarkdown';
import { SiteLayout } from '../components/SiteLayout';
import { leaveTo } from '../leaveSite';
import { useNextPath } from '../useNextPath';
import { SiteAgeGate } from '../components/SiteAgeGate';
import {
  useAgeGateAuthenticationHandoff,
  useSiteAgeGateAuthentication,
} from '../ageGateAuthenticationContext';
import {
  AgeGateAuthenticationChangedError,
  bindAgeGateAuthentication,
  cancelAgeGateAuthentication,
  completeAgeGateAuthentication,
  readAgeGateAuthentication,
  withAgeGateAuthentication,
} from '@/lib/ageGateAuthentication';
import type { BoundAgeGateAuthentication } from '@/types';

/** Create an account on the site, after the age question. */
export function RegisterPage() {
  return <SiteAgeGate forAuthentication><RegisterForm /></SiteAgeGate>;
}

/** Same rules as the game's own register form, and the same session. */
function RegisterForm() {
  const { next, carry } = useNextPath();
  const gate = useSiteAgeGateAuthentication();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [startedSignedIn] = useState(() => AuthService.isAuthenticated());
  const [accountCreated, setAccountCreated] = useState(startedSignedIn);
  const [checking, setChecking] = useState(startedSignedIn);
  const [policy, setPolicy] = useState<PublicPrivacyPolicy | null>(null);
  const checkedExisting = useRef(false);
  // The name the rule check passed, for the policy step's retry to send as the first attempt did.
  const checkedName = useRef('');
  // An answer carried in the address wins; one given on this page comes from the gate.
  const [authenticationFlow] = useState(() =>
    startedSignedIn ? null : readAgeGateAuthentication() ?? gate.flow);
  const keepOwnFlow = useAgeGateAuthenticationHandoff(authenticationFlow);
  const continueAuthentication = () => {
    keepOwnFlow();
    gate.continueAuthentication();
  };
  const boundAgeGateAuthenticationRef = useRef<BoundAgeGateAuthentication | null>(null);
  const [pendingAgeGateCompletion, setPendingAgeGateCompletion] =
    useState<BoundAgeGateAuthentication | null>(null);

  const bindPendingAgeGateAnswer = useCallback(() => {
    if (!authenticationFlow) return null;
    const bound = boundAgeGateAuthenticationRef.current ?? bindAgeGateAuthentication(authenticationFlow);
    boundAgeGateAuthenticationRef.current = bound;
    return bound;
  }, [authenticationFlow]);

  const persistAgeGateAnswer = useCallback(async (flow: BoundAgeGateAuthentication) => {
    setBusy(true);
    setError('');
    try {
      await completeAgeGateAuthentication(flow);
      setPendingAgeGateCompletion(null);
      leaveTo(next);
    } catch (failure) {
      if (failure instanceof AgeGateAuthenticationChangedError) setPendingAgeGateCompletion(null);
      setError((failure as Error).message || 'Failed to record your content-warning answer');
    } finally {
      setBusy(false);
    }
  }, [next]);

  const finishAuthentication = useCallback(async () => {
    if (!authenticationFlow) {
      leaveTo(next);
      return;
    }
    const flow = bindPendingAgeGateAnswer();
    if (!flow) return;
    setPendingAgeGateCompletion(flow);
    await persistAgeGateAnswer(flow);
  }, [authenticationFlow, bindPendingAgeGateAnswer, next, persistAgeGateAnswer]);

  const checkAccountPolicy = useCallback(async () => {
    setChecking(true);
    setError('');
    try {
      const state = await PolicyService.fetchPolicies();
      const pending = state.privacyPolicy;
      if (pending && !pending.accepted) {
        setPolicy({ title: pending.title, body: pending.body });
      } else {
        await finishAuthentication();
      }
    } catch (failure) {
      setError((failure as Error).message || 'Could not load the privacy policy');
    } finally {
      setChecking(false);
    }
  }, [finishAuthentication]);

  useEffect(() => {
    if (!startedSignedIn || checkedExisting.current) return;
    checkedExisting.current = true;
    void checkAccountPolicy();
  }, [checkAccountPolicy, startedSignedIn]);

  const submit = async () => {
    setError('');

    // Validate before the policy step; AuthService repeats the server rules at the network boundary.
    const usernameVerdict = checkUsername(username);
    if (!usernameVerdict.ok) {
      setError(usernameVerdict.error);
      return;
    }
    if (!password) {
      setError('Enter a password');
      return;
    }
    if (password.length < 6) {
      setError('Use a password of at least 6 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords don't match");
      return;
    }
    if (email.trim() && !AuthService.isValidEmail(email.trim())) {
      setError('Enter a valid email address');
      return;
    }

    checkedName.current = usernameVerdict.username;
    setBusy(true);
    try {
      let currentPolicy: PublicPrivacyPolicy | null = null;
      let policyReadFailed = false;
      try {
        currentPolicy = await PolicyService.fetchPublicPrivacyPolicy();
      } catch (failure) {
        console.error('Failed to read the privacy policy before signup:', failure);
        policyReadFailed = true;
      }

      if (currentPolicy) {
        setPolicy(currentPolicy);
        return;
      }

      await AuthService.register(usernameVerdict.username, password, email.trim());
      setAccountCreated(true);
      bindPendingAgeGateAnswer();
      if (policyReadFailed) await checkAccountPolicy();
      else await finishAuthentication();
    } catch (failure) {
      setError((failure as Error).message || 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  const acceptPolicy = async () => {
    setBusy(true);
    setError('');
    const creating = !accountCreated;

    if (creating) {
      try {
        await AuthService.register(checkedName.current, password, email.trim());
        setAccountCreated(true);
        bindPendingAgeGateAnswer();
      } catch (failure) {
        setPolicy(null);
        setError((failure as Error).message || 'Registration failed');
        setBusy(false);
        return;
      }
    }

    try {
      await PolicyService.acceptPrivacyPolicy();
      setPolicy(null);
      await finishAuthentication();
    } catch (failure) {
      setError(creating
        ? "Your account was created, but your acceptance didn't save. Try again."
        : (failure as Error).message || 'Failed to record your acceptance');
    } finally {
      setBusy(false);
    }
  };

  const leavePolicy = () => {
    setPolicy(null);
    setError('');
    if (accountCreated) {
      const flow = boundAgeGateAuthenticationRef.current ?? authenticationFlow;
      if (flow) cancelAgeGateAuthentication(flow);
      boundAgeGateAuthenticationRef.current = null;
      AuthService.logout();
      setAccountCreated(false);
    }
  };

  if (policy) {
    return (
      <SiteLayout
        title={policy.title}
        subtitle={accountCreated
          ? 'Accept the current policy to finish setting up your account.'
          : 'Read and accept the policy to create your account.'}
        width="page"
      >
        <SiteMarkdown text={policy.body} />
        {error && <p role="alert" className="mt-4 text-helper text-destructive">{error}</p>}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={leavePolicy} disabled={busy}>
            {accountCreated ? 'Sign Out' : 'Decline'}
          </Button>
          <Button onClick={() => { void acceptPolicy(); }} disabled={busy}>
            {busy ? 'Recording Acceptance…' : accountCreated ? 'Accept' : 'Accept and Create Account'}
          </Button>
        </div>
      </SiteLayout>
    );
  }

  if (accountCreated) {
    const finishingAgeGate = pendingAgeGateCompletion !== null;
    return (
      <SiteLayout title="Finish Account Setup">
        <p className="text-body text-muted-foreground">
          {checking
            ? 'Checking your account…'
            : finishingAgeGate
              ? 'Your account is ready. Save the content-warning answer to continue.'
              : 'Your account is signed in, but its privacy answer could not be checked.'}
        </p>
        {error && <p role="alert" className="mt-4 text-helper text-destructive">{error}</p>}
        {!checking && (
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={leavePolicy}>Sign Out</Button>
            <Button
              onClick={() => {
                if (pendingAgeGateCompletion) void persistAgeGateAnswer(pendingAgeGateCompletion);
                else void checkAccountPolicy();
              }}
              disabled={busy}
            >
              {busy ? 'Saving…' : finishingAgeGate ? 'Retry' : 'Try Again'}
            </Button>
          </div>
        )}
      </SiteLayout>
    );
  }

  return (
    <SiteLayout title="Create Account" subtitle="One account for the site and for the game.">
      <AccountForm
        onSubmit={() => { void submit(); }}
        error={error}
        busy={busy}
        submitLabel="Create Account"
        busyLabel="Creating Account…"
        footer={<>
          Already have an account?{' '}
          <a
            className="text-primary hover:underline"
            href={withAgeGateAuthentication(`/login${carry}`, authenticationFlow)}
            onClick={continueAuthentication}
          >Sign in</a>
        </>}
      >
        <Field
          id="username"
          label="Username"
          autoComplete="username"
          inputProps={USERNAME_INPUT_PROPS}
          autoFocus
          hint={USERNAME_RULE_HELP}
          value={username}
          onChange={setUsername}
        />
        {/* Optional: the account works without one, and the hint says what it buys. */}
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          hint="Optional. Lets you reset your password once you confirm it by email."
          value={email}
          onChange={setEmail}
        />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 6 characters."
          value={password}
          onChange={setPassword}
        />
        <Field
          id="confirm-password"
          label="Confirm Password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={setConfirmPassword}
        />
      </AccountForm>
    </SiteLayout>
  );
}
