import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import AuthService from '@/services/AuthService';
import { usernameProfilePath } from '@/lib/usernameRule';
import { leaveTo } from '../leaveSite';
import { signInTo } from '../nextPath';
import { SiteLayout } from '../components/SiteLayout';

/** Where `/profile` sends a reader who has no session: sign in, then come back here. */
const SIGN_IN = signInTo('/profile');

/**
 * `/profile` — the link a player can follow without knowing how their own name is spelled in a URL.
 *
 * It holds nothing of its own. A session names the profile to open; no session means the reader has to
 * sign in first, and the return path brings them back to this same redirect rather than to a name the
 * link could not have known.
 */
export function OwnProfilePage() {
  const { t } = useTranslation('site');
  const username = AuthService.getCurrentUser()?.username;

  useEffect(() => {
    leaveTo(username ? usernameProfilePath(username) : SIGN_IN);
  }, [username]);

  // On screen only for the moment the browser takes to leave, so it says where, not nothing.
  return (
    <SiteLayout title={t(($) => $.site.ownProfile.title)}>
      <p className="text-body text-muted-foreground">
        {username ? t(($) => $.site.ownProfile.opening) : t(($) => $.site.common.takingToSignIn)}
      </p>
    </SiteLayout>
  );
}
