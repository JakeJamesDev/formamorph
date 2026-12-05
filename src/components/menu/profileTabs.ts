/** Tabs on the profile dialog. Guarded against the dev-router ledger by `devRouter.test.ts`. */
// eslint-disable-next-line no-restricted-syntax -- tab ids
export const PROFILE_TABS = ['messages', 'notifications', 'terms', 'settings'] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];
