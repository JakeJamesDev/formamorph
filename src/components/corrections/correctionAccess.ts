import { useCallback, useEffect, useRef, useState } from 'react';
import { useMountedRef } from '@/lib/useMountedRef';
import AuthService from '@/services/AuthService';
import CorrectionService from '@/services/CorrectionService';
import type { CodedError } from '@/services/responseError';
import type { AnswerablePolicy, ContributorAgreement } from '@/types';

/** What the person started; it picks the sign-in sentence and whether the agreement applies. */
export type AccessPurpose = 'send' | 'vote' | 'mine' | 'withdraw' | 'review';

/** The step the person must take before their action runs. */
export type AccessStep =
  | { kind: 'signIn'; purpose: AccessPurpose }
  | { kind: 'policy'; policy: AnswerablePolicy }
  | { kind: 'agreement'; agreement: ContributorAgreement; changed: boolean };

/** The sign-in, Privacy Policy and contributor agreement steps in front of a correction action. */
export interface CorrectionAccess {
  step: AccessStep | null;
  busy: boolean;
  /** A failure of a step itself, in words. */
  error: string | null;
  /** Runs `action` once the person has passed every step it needs. Errors other than a step's go to `onError`. */
  run: (purpose: AccessPurpose, action: () => Promise<void>, onError?: (error: unknown) => void) => void;
  signIn: () => void;
  acceptPolicy: () => void;
  acceptAgreement: () => void;
  cancel: () => void;
}

export interface CorrectionAccessOptions {
  /** Opens the surface's sign-in. */
  onSignIn: () => void;
  /** Set where an app-wide prompt answers a Privacy Policy refusal, so this flow draws no second one. */
  privacyPromptElsewhere?: boolean;
}

export const AGREEMENT_REQUIRED = 'AGREEMENT_REQUIRED';
const PRIVACY_REQUIRED = 'PRIVACY_REQUIRED';
const AGREEMENT_REREAD = new Set(['AGREEMENT_TEXT_CHANGED', 'AGREEMENT_VERSION_OUTDATED']);

/** What this session already passed, so a second send asks nothing. */
interface Clearance {
  token: string | null;
  privacy: boolean;
  agreement: boolean;
}

let clearance: Clearance = { token: null, privacy: false, agreement: false };

/** The current session's record; a new token starts a new one. */
function clearanceNow(): Clearance {
  if (clearance.token !== AuthService.token) clearance = { token: AuthService.token, privacy: false, agreement: false };
  return clearance;
}

/** Forgets what every session passed. For tests. */
export function resetCorrectionAccessForTests(): void {
  clearance = { token: null, privacy: false, agreement: false };
}

export const codeOf = (error: unknown): string | undefined => (error as CodedError | null | undefined)?.code;

/** A refusal's flat values, or none. */
export const paramsOf = (error: unknown): Readonly<Record<string, unknown>> =>
  (error as CodedError | null | undefined)?.params ?? {};

const agreementCurrent = (agreement: ContributorAgreement) => agreement.acceptance?.version === agreement.version;

/** A thrown value in words. */
export const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

interface Pending {
  purpose: AccessPurpose;
  action: () => Promise<void>;
  onError?: (error: unknown) => void;
  /** Set once a step refusal sent the action back through the steps. */
  retried?: boolean;
}

/** The step flow one correction screen shares between its actions. */
export function useCorrectionAccess({ onSignIn, privacyPromptElsewhere = false }: CorrectionAccessOptions): CorrectionAccess {
  const [step, setStep] = useState<AccessStep | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<Pending | null>(null);
  const mounted = useMountedRef();

  const advance = useCallback(async (): Promise<void> => {
    const next = pending.current;
    if (!next) return;
    setError(null);
    if (!CorrectionService.signedIn()) {
      setStep({ kind: 'signIn', purpose: next.purpose });
      return;
    }

    setBusy(true);
    try {
      const cleared = clearanceNow();
      if (!cleared.privacy) {
        const policy = await CorrectionService.privacyPolicy();
        if (!mounted.current) return;
        if (policy && !policy.accepted) {
          setStep({ kind: 'policy', policy });
          return;
        }
        cleared.privacy = true;
      }
      if (next.purpose === 'send' && !cleared.agreement) {
        const agreement = await CorrectionService.agreement();
        if (!mounted.current) return;
        if (!agreementCurrent(agreement)) {
          setStep({ kind: 'agreement', agreement, changed: false });
          return;
        }
        cleared.agreement = true;
      }
    } catch (failure) {
      if (mounted.current) setError(messageOf(failure));
      return;
    } finally {
      if (mounted.current) setBusy(false);
    }

    pending.current = null;
    setStep(null);
    try {
      await next.action();
    } catch (failure) {
      if (!mounted.current) return;
      const code = codeOf(failure);
      // A step refusal goes back through the steps once; a second one means the reads disagree with the send.
      // Where the app's own prompt answers a policy refusal, the action reports it and the person sends again.
      const again = !next.retried
        && (code === AGREEMENT_REQUIRED || (code === PRIVACY_REQUIRED && !privacyPromptElsewhere));
      if (code === AGREEMENT_REQUIRED) clearanceNow().agreement = false;
      if (code === PRIVACY_REQUIRED) clearanceNow().privacy = false;
      if (again) {
        pending.current = { ...next, retried: true };
        void advance();
      } else if (next.onError) {
        next.onError(failure);
      } else {
        setError(messageOf(failure));
      }
    }
  }, [mounted, privacyPromptElsewhere]);

  const run = useCallback<CorrectionAccess['run']>((purpose, action, onError) => {
    pending.current = { purpose, action, onError };
    void advance();
  }, [advance]);

  // A sign-in in the app finishes on this screen, so the action it waited for goes on.
  const signedInFor = step?.kind === 'signIn';
  useEffect(() => AuthService.onSessionChanged(() => {
    if (signedInFor && CorrectionService.signedIn()) void advance();
  }), [signedInFor, advance]);

  const acceptPolicy = useCallback(() => {
    void (async () => {
      setBusy(true);
      setError(null);
      try {
        await CorrectionService.acceptPrivacyPolicy();
        if (!mounted.current) return;
        clearanceNow().privacy = true;
      } catch (failure) {
        if (mounted.current) setError(messageOf(failure));
        return;
      } finally {
        if (mounted.current) setBusy(false);
      }
      void advance();
    })();
  }, [advance, mounted]);

  const acceptAgreement = useCallback(() => {
    if (step?.kind !== 'agreement') return;
    const { version, bodyHash } = step.agreement;
    void (async () => {
      setBusy(true);
      setError(null);
      try {
        await CorrectionService.acceptAgreement(version, bodyHash);
        if (!mounted.current) return;
        clearanceNow().agreement = true;
      } catch (failure) {
        if (!mounted.current) return;
        if (AGREEMENT_REREAD.has(codeOf(failure) ?? '')) {
          // The text changed since it was read: show the new text before a new accept.
          try {
            const agreement = await CorrectionService.agreement();
            if (mounted.current) setStep({ kind: 'agreement', agreement, changed: true });
          } catch (reread) {
            if (mounted.current) setError(messageOf(reread));
          }
        } else {
          setError(messageOf(failure));
        }
        return;
      } finally {
        if (mounted.current) setBusy(false);
      }
      void advance();
    })();
  }, [step, advance, mounted]);

  const cancel = useCallback(() => {
    pending.current = null;
    setStep(null);
    setError(null);
  }, []);

  return { step, busy, error, run, signIn: onSignIn, acceptPolicy, acceptAgreement, cancel };
}
