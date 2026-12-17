import type { OwnerId } from '@/lib/scope';
import type { PersonaRef, ValuedWorldOption, WorldOptionValueOf } from '@/types';
import { delegate, type FamilyShape } from './delegate';

/** Clock and panel actions: the clock, trait and option switches, persona, the location offer and the Action List tray. */
export interface ClockPanelActions {
  onSetClock: (target: number) => void;
  onToggleTrait: (traitId: string, enabled: boolean, ownerId: OwnerId, ownerName: string | null) => void;
  onChangeWorldOption: (option: ValuedWorldOption, value: WorldOptionValueOf) => void;
  onPersonaChange: (ref: PersonaRef, name: string | null) => boolean;
  onDismissTraitCascade: () => void;
  goToSuggestedLocation: () => void;
  dismissSuggestedLocation: () => void;
  undoNewestAction: () => void;
  toggleActionHidden: (id: string) => void;
}

export const CLOCK_PANEL_SHAPE: FamilyShape<ClockPanelActions> = {
  onSetClock: true, onToggleTrait: true, onChangeWorldOption: true, onPersonaChange: true, onDismissTraitCascade: true,
  goToSuggestedLocation: true, dismissSuggestedLocation: true, undoNewestAction: true, toggleActionHidden: true,
};

export const createClockPanelActions = (latest: () => ClockPanelActions): ClockPanelActions => delegate(CLOCK_PANEL_SHAPE, latest);
