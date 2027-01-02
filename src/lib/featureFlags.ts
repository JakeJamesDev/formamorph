/**
 * What this build has. The Steam switch (`VITE_STEAM_BUILD`) sets every capability.
 */

/** DEV: `edition=steam` on a dev route shows the Steam build's screens; `edition=standard` ends it. */
export const DEV_EDITION_KEY = 'formamorph_devEdition';

function devSteamEdition(): boolean {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false;
  const asked = /[?&]edition=([a-z]+)/.exec(window.location.hash)?.[1];
  if (asked) window.sessionStorage.setItem(DEV_EDITION_KEY, asked);
  return window.sessionStorage.getItem(DEV_EDITION_KEY) === 'steam';
}

export const STEAM_BUILD = import.meta.env.VITE_STEAM_BUILD === 'true' || devSteamEdition();

/** Accounts, Community Creations and everything else that talks to the community server. */
export const COMMUNITY_ENABLED = !STEAM_BUILD && import.meta.env.VITE_ENABLE_COMMUNITY !== 'false';

/** The hosted AI for Supporters. */
export const FORMAMORPH_AI_ENABLED = STEAM_BUILD || COMMUNITY_ENABLED;

/** Everything that offers or names the Patreon. */
export const PATREON_OFFERS_ENABLED = COMMUNITY_ENABLED;

/** The anonymous setup funnel and the active install count. */
export const USAGE_REPORTS_ENABLED = COMMUNITY_ENABLED;

/** Help routes and prompts into community screens: Feedback, Correct Text, accounts, data contributions. */
export const SERVER_SCREENS_ENABLED = !STEAM_BUILD;

export const AVATARS_ENABLED = !STEAM_BUILD;

/** The app finds and installs its own updates. Steam does that for the Steam build. */
export const SELF_UPDATE_ENABLED = !STEAM_BUILD;

/** The Demo AI, the free shared endpoint behind the Default preset. */
export const DEMO_AI_ENABLED = !STEAM_BUILD;
