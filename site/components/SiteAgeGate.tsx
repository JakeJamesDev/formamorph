import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AgeGateDialog } from '@/components/community/AgeGateDialog';
import { Button } from '@/components/ui/button';
import { AGE_GATE_VERSION, acceptAgeGate, isAgeAttested } from '@/lib/ageGate';
import {
  beginAgeGateAuthentication,
  cancelAgeGateAuthentication,
} from '@/lib/ageGateAuthentication';
import type { AgeGateAuthenticationFlow } from '@/types';
import AgeGateService from '@/services/AgeGateService';
import AuthService from '@/services/AuthService';
import {
  SiteAgeGateAuthenticationContext,
  useAgeGateAuthenticationHandoff,
} from '../ageGateAuthenticationContext';
import { leaveTo } from '../leaveSite';
import { SiteLayout } from './SiteLayout';

type GateState = 'checking' | 'prompt' | 'accepted' | 'failed';

/**
 * Drop the community caches the way the game's gate does. The module loads on demand because it reaches
 * the world store, which the account entry chunk must not carry.
 */
const purgeCommunityCaches = (): Promise<void> =>
  import('@/lib/communityCaches')
    .then((caches) => caches.purgeCommunityCaches())
    .catch((error: unknown) => console.error('Failed to drop the community caches:', error));

const initialState = (): GateState => {
  if (AuthService.isAuthenticated()) return 'checking';
  return isAgeAttested() ? 'accepted' : 'prompt';
};

/**
 * The attestation that stands in front of community content here, exactly as it does in the game.
 *
 * Guests share the app's local record. Signed-in readers restore and write the account record first,
 * then mirror a successful answer locally for the game on this device.
 *
 * The children are not rendered at all until the answer is in, rather than hidden behind the dialog: a
 * mounted profile fetches, and a fetch is the page having already been visited.
 */
export function SiteAgeGate({ children, forAuthentication = false }: {
  children: ReactNode;
  /** The children sign the visitor in, so a session change after the answer is theirs to finish. */
  forAuthentication?: boolean;
}) {
  const { t, i18n } = useTranslation('site');
  const [sessionToken, setSessionToken] = useState(AuthService.token);
  const [state, setState] = useState<GateState>(initialState);
  const childrenOwnSession = useRef(false);
  childrenOwnSession.current = forAuthentication && state === 'accepted';
  const [saving, setSaving] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [readAttempt, setReadAttempt] = useState(0);
  const [authenticationFlow, setAuthenticationFlow] = useState<AgeGateAuthenticationFlow | null>(null);
  const continueAuthentication = useAgeGateAuthenticationHandoff(authenticationFlow);
  const authentication = useMemo(
    () => ({ flow: authenticationFlow, continueAuthentication }),
    [authenticationFlow, continueAuthentication],
  );

  useEffect(() => AuthService.onSessionChanged(() => {
    if (childrenOwnSession.current) return;
    setSessionToken(AuthService.token);
    setAuthenticationFlow((flow) => {
      if (flow) cancelAgeGateAuthentication(flow);
      return null;
    });
  }), []);

  useEffect(() => {
    setSaving(false);
    setWriteError(null);

    if (!sessionToken) {
      setState(isAgeAttested() ? 'accepted' : 'prompt');
      return;
    }

    let current = true;
    setState('checking');
    setReadError(null);
    AgeGateService.read()
      .then((answer) => {
        if (!current || AuthService.token !== sessionToken) return;
        if (answer.requiredVersion !== AGE_GATE_VERSION) {
          setReadError(answer.requiredVersion > AGE_GATE_VERSION
            ? i18n.t(($) => $.site.ageGate.updateApp)
            : i18n.t(($) => $.site.ageGate.serverNotReady));
          setState('failed');
          return;
        }
        if (answer.accepted) {
          acceptAgeGate();
          setState('accepted');
        } else {
          setState('prompt');
        }
      })
      .catch((error: unknown) => {
        if (current && AuthService.token === sessionToken) {
          setReadError((error as Error).message || i18n.t(($) => $.site.ageGate.checkFailed));
          setState('failed');
        }
      });

    return () => { current = false; };
  }, [readAttempt, sessionToken, i18n]);

  // An unresolved or failed lookup is not an answer, so it drops nothing.
  const unanswered = state === 'prompt';
  useEffect(() => {
    if (unanswered) void purgeCommunityCaches();
  }, [unanswered]);

  if (state === 'accepted') {
    return (
      <SiteAgeGateAuthenticationContext.Provider value={authentication}>
        {children}
      </SiteAgeGateAuthenticationContext.Provider>
    );
  }
  if (state === 'checking') return null;
  if (state === 'failed') {
    return (
      <SiteLayout title={t(($) => $.site.ageGate.unavailableTitle)} subtitle={t(($) => $.site.ageGate.unavailableSubtitle)}>
        <div className="space-y-4">
          <p role="alert" className="text-label text-destructive">{readError}</p>
          <Button onClick={() => setReadAttempt((attempt) => attempt + 1)}>{t(($) => $.site.common.retry)}</Button>
        </div>
      </SiteLayout>
    );
  }

  const accept = async () => {
    if (!sessionToken) {
      acceptAgeGate();
      setAuthenticationFlow(beginAgeGateAuthentication());
      setState('accepted');
      return;
    }

    const token = sessionToken;
    setSaving(true);
    setWriteError(null);
    try {
      await AgeGateService.accept(AGE_GATE_VERSION);
      if (AuthService.token !== token) return;
      acceptAgeGate();
      setState('accepted');
    } catch (error) {
      if (AuthService.token === token) setWriteError((error as Error).message || t(($) => $.site.ageGate.recordFailed));
    } finally {
      if (AuthService.token === token) setSaving(false);
    }
  };

  return (
    <AgeGateDialog
      open
      onAccept={() => { void accept(); }}
      // Declining is a refusal of the whole surface, not of this one profile, so it leaves for the
      // landing page rather than returning the reader to a link they have already said no to. The purge
      // finishes first: leaving would cancel a chunk still loading.
      onDecline={() => { void purgeCommunityCaches().finally(() => leaveTo('/')); }}
      declineNote={t(($) => $.site.ageGate.declineNote)}
      busy={saving}
      error={writeError}
      acceptLabel={writeError ? t(($) => $.site.common.retry) : t(($) => $.site.common.accept)}
    />
  );
}
