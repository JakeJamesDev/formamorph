import type { AllowEntry } from './scan';

/** Overflows that are the design, such as an ellipsis on a long world name, each with its reason. */
export const OVERFLOW_ALLOW_LIST: readonly AllowEntry[] = [
  {
    screen: 'any',
    selector: '[data-content-clamp], [data-content-clamp] *',
    reason: 'Player, world or community text (names, descriptions, questions, review rows) cut to its box on purpose.',
  },
];

/** Screens the check cannot open, each with its reason. Someone checks these by hand. */
export const UNREACHABLE_SCREENS: readonly { screen: string; reason: string }[] = [];
