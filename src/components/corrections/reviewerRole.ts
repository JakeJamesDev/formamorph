import { useEffect, useState } from 'react';
import AuthService from '@/services/AuthService';
import CorrectionService from '@/services/CorrectionService';
import type { ReviewerRole } from '@/types';

/** No role: a guest, an account that reviews nothing, or a server that did not answer. */
export const NO_ROLE: ReviewerRole = { staff: false, languages: [] };

/** Whether the role opens any queue. */
export const reviewsAny = (role: ReviewerRole): boolean => role.staff || role.languages.length > 0;

/** The caller's reviewer role: null until the server answers, then the role. A new session reads it again. */
export function useReviewerRole(): ReviewerRole | null {
  const [token, setToken] = useState(AuthService.token);
  const [role, setRole] = useState<ReviewerRole | null>(null);

  useEffect(() => AuthService.onSessionChanged(() => setToken(AuthService.token)), []);

  useEffect(() => {
    let current = true;
    setRole(null);
    if (!CorrectionService.signedIn()) {
      setRole(NO_ROLE);
      return;
    }
    CorrectionService.reviewerRole().then(
      (answer) => { if (current) setRole(answer); },
      () => { if (current) setRole(NO_ROLE); },
    );
    return () => { current = false; };
  }, [token]);

  return role;
}
