import { i18n } from '@/i18n/instance';

/** What the player reads when Patreon can't confirm their pledge; the app and the account page share it. */
export const hostedUnconfirmedReason = (): string => i18n.t(($) => $.shared.hostedAi.unconfirmedReason);
