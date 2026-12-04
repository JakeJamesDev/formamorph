import * as React from 'react';

/** The environment variable that turns the element stack recording back on for a run. */
export const ELEMENT_STACKS_SWITCH = 'FORMAMORPH_ELEMENT_STACKS';

// React's development build records a stack per element while this counter is under 10,000.
const COUNTER = 'recentlyCreatedOwnerStacks';

// React's types do not declare its internals object, so the cast goes through unknown.
const internals = (React as unknown as Record<string, unknown>).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE as
  Record<string, unknown> | undefined;

/** Turns the element stack recording on or off for every React element made after the call. */
export function recordElementStacks(record: boolean): void {
  if (!internals || !(COUNTER in internals)) return; // a production build records none
  Object.defineProperty(internals, COUNTER, record
    ? { value: 0, writable: true, configurable: true, enumerable: true }
    : { get: () => Infinity, set: () => {}, configurable: true, enumerable: true });
}

/** Applies the switch as the environment sets it: off unless the variable is `1`. */
export function applyElementStackSwitch(env: Record<string, string | undefined> = process.env): void {
  recordElementStacks(env[ELEMENT_STACKS_SWITCH] === '1');
}
