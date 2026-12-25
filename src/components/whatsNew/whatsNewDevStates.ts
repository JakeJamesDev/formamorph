/** The What's New dev route's canned builds, picked with `tab=…`. */
// eslint-disable-next-line no-restricted-syntax -- dev-route state ids, not text
export const WHATS_NEW_DEV_STATES = ['web', 'upToDate', 'update', 'missingLauncher', 'patch'] as const;
export type WhatsNewDevState = (typeof WHATS_NEW_DEV_STATES)[number];
