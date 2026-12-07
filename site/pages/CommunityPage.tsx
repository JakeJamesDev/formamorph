import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import CommunityBrowserHost from '@/views/CommunityBrowserHost';
import { UserProfileContext } from '@/contexts/userProfileStore';
import { WEBSITE_COMMUNITY_CAPABILITIES } from '@/lib/communityBrowserCapabilities';
import { kindOf } from '@/lib/catalogKinds';
import type { WorldRecord } from '@/components/WorldDetails';
import { leaveTo } from '../leaveSite';
import { signInTo } from '../nextPath';
import { PROFILE_LINKS } from '../profileLinks';
import { SiteAgeGate } from '../components/SiteAgeGate';
import { SiteLayout } from '../components/SiteLayout';
import { CommunityOpenInAppLink } from '../components/CommunityOpenInAppLink';
import {
  communityListingPath,
  communityListingTarget,
  type CommunityListing,
  type CommunityListingTarget,
} from '../communityListing';
import { navigateSite, useSiteLocation } from '../router';

/** The public, read-only community catalog. The warning gate stays outside the host so it cannot fetch early. */
export function CommunityPage() {
  const { t } = useTranslation('site');
  const { pathname } = useSiteLocation();
  const [target, setTarget] = useState<CommunityListingTarget>(() => communityListingTarget(pathname));
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    setTarget(communityListingTarget(pathname));
    setUnavailable(false);
  }, [pathname]);

  const setListing = useCallback((listing: CommunityListing | null) => {
    if (target.status === 'listing'
      && listing
      && target.listing.id === listing.id
      && target.listing.kind === listing.kind) return;
    if (target.status === 'catalog' && !listing) return;

    navigateSite(listing ? communityListingPath(listing) : '/community');
  }, [target]);

  // Held identities: the host's listing effect lists these among its inputs, so a fresh function each
  // render would re-run it while the router is still a render behind the click.
  const closeBrowser = useCallback((nextOpen: boolean) => { if (!nextOpen) leaveTo('/'); }, []);
  const markUnavailable = useCallback(() => setUnavailable(true), []);

  const signInToLike = useCallback((world: WorldRecord) => {
    leaveTo(signInTo(communityListingPath({
      id: String(world._id || world.id),
      kind: kindOf(world),
    })));
  }, []);

  if (target.status === 'invalid') {
    return (
      <SiteAgeGate>
        <SiteLayout title={t(($) => $.site.community.unavailableTitle)} subtitle={t(($) => $.site.community.unavailableSubtitle)}>
          <p role="alert" className="text-label text-destructive">{t(($) => $.site.community.linkUnavailable)}</p>
        </SiteLayout>
      </SiteAgeGate>
    );
  }

  const listing = target.status === 'listing' ? target.listing : null;

  return (
    <SiteAgeGate>
      <UserProfileContext.Provider value={PROFILE_LINKS}>
        <SiteLayout surface>
          {unavailable && (
            <p role="alert" className="px-6 py-3 text-label text-destructive">
              {t(($) => $.site.community.noLongerAvailable)}
            </p>
          )}
          <CommunityBrowserHost
            open
            onOpenChange={closeBrowser}
            presentation="embedded"
            filterPreferences={{ storageKey: 'FORMAMORPH_websiteCommunityFilters', defaultSortField: 'likes' }}
            capabilities={WEBSITE_COMMUNITY_CAPABILITIES}
            listing={unavailable ? null : listing}
            onListingChange={setListing}
            onListingUnavailable={markUnavailable}
            onGuestLike={signInToLike}
            detailsAction={listing && !unavailable ? <CommunityOpenInAppLink listing={listing} /> : undefined}
          />
        </SiteLayout>
      </UserProfileContext.Provider>
    </SiteAgeGate>
  );
}
