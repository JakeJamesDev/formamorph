import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AuthService from '@/services/AuthService';
import { COMMUNITY_ENABLED } from '@/lib/featureFlags';
import { onSignInSucceeded } from '@/lib/signInStore';
import { useAgeGate } from '@/contexts/AgeGateContext';
import type { WorldRecord } from '@/components/WorldDetails';

export interface SessionValue {
  isAuthenticated: boolean;
  currentUser: WorldRecord | null;
  /** Bumped each time a session ends, so a surface opened under the old one can tell it is gone. */
  sessionGeneration: number;
  /** Re-read the held account after this tab changed it, such as a new avatar. */
  rereadUser: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

/** The signed-in account for every screen, kept in step with the auth service and other tabs. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { attested } = useAgeGate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<WorldRecord | null>(null);
  const [sessionGeneration, setSessionGeneration] = useState(0);
  // Bumped when another tab signs in, so the check below re-reads the identity.
  const [adoptedSessionNonce, setAdoptedSessionNonce] = useState(0);

  // The profile check. It waits on the age attestation, so a held token stays unused until the player
  // has answered, and a decline (which signs out) is never overtaken by a session adopted first.
  useEffect(() => {
    if (!COMMUNITY_ENABLED || !attested) return;
    let current = true;
    const isLoggedIn = AuthService.isAuthenticated();
    setIsAuthenticated(isLoggedIn);
    if (!isLoggedIn) return;

    const user = AuthService.getCurrentUser();
    setCurrentUser(user);
    AuthService.fetchUserProfile()
      .then((refreshedUser) => {
        if (!current) return;
        if (refreshedUser) {
          if (!refreshedUser.username && user && user.username) refreshedUser.username = user.username;
          setCurrentUser(refreshedUser);
        } else {
          // Token expired or invalid.
          setIsAuthenticated(false);
          setCurrentUser(null);
        }
      })
      // A held user with a username stays in use when the refresh fails.
      .catch((error: unknown) => console.error('Error refreshing user profile:', error));

    return () => { current = false; };
  }, [attested, adoptedSessionNonce]);

  // Sign-out comes from more than one button: the privacy prompt and any 401 end the session too.
  useEffect(() => AuthService.onSessionEnded(() => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setSessionGeneration((generation) => generation + 1);
  }), []);

  // A held account rewritten elsewhere (a rename, an email change) shows its new fields.
  useEffect(() => AuthService.onSessionChanged(() => {
    setCurrentUser((held) => (held && AuthService.isAuthenticated() ? AuthService.getCurrentUser() : held));
  }), []);

  // The shared sign-in dialog, raised from any screen.
  useEffect(() => onSignInSucceeded(() => {
    setIsAuthenticated(true);
    setCurrentUser(AuthService.getCurrentUser());
  }), []);

  // A sign-in on the site writes the same session; the check above adopts it.
  useEffect(() => AuthService.onSessionAdopted(() => {
    setAdoptedSessionNonce((nonce) => nonce + 1);
  }), []);

  const rereadUser = useCallback(() => setCurrentUser(AuthService.getCurrentUser()), []);
  const value = useMemo<SessionValue>(
    () => ({ isAuthenticated, currentUser, sessionGeneration, rereadUser }),
    [isAuthenticated, currentUser, sessionGeneration, rereadUser],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession needs a SessionProvider');
  return value;
}
