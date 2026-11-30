/** The Modifier Display reference's states, one dev route each (`#dev?modal=modifierDisplay&tab=<state>`). */
export const MODIFIER_DISPLAY_STATES = [
  'breakdown', 'traitSources', 'bodySource', 'effects', 'effectsEmpty', 'calloutItem', 'calloutScript',
] as const;
export type ModifierDisplayState = (typeof MODIFIER_DISPLAY_STATES)[number];
