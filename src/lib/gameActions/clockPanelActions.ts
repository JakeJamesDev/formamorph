import { i18n } from '@/i18n/instance';
import { mergingClockFrom, toggleHidden, type SkillFacts } from '@/lib/actionList';
import { hasEntityOffer, moveWithPlayer, NO_ENTITY_OFFER } from '@/lib/entityFollowing';
import * as followerBook from '@/lib/followerBook';
import { clampClockEdit, sameStoryMinute, storyMinute } from '@/lib/gameClock';
import { personaKey } from '@/lib/personaPick';
import { keepFollowerRows } from '@/lib/playerMove';
import type { PlaythroughStore } from '@/lib/playthroughState';
import { logTo } from '@/lib/playthroughWrites';
import type { GameViewStore } from '@/lib/gameViewState';
import type { OwnerId } from '@/lib/scope';
import { traitNameIn } from '@/lib/traitRuntime';
import type { WeatherChange } from '@/lib/weather';
import { optionValue, optionValueRef } from '@/lib/worldOptions';
import type { PersonaRef, ValuedWorldOption, WorldOptionValueOf } from '@/types';
import { changeLocationOver } from './changeLocation';
import type { FamilyShape } from './familyShape';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import type { RunControl } from './runControl';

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
  queueSkill: (facts: SkillFacts) => void;
  /** Takes the queued Skill `id` out of the Action List. */
  cancelSkill: (id: string) => void;
}

export const CLOCK_PANEL_SHAPE: FamilyShape<ClockPanelActions> = {
  onSetClock: true, onToggleTrait: true, onChangeWorldOption: true, onPersonaChange: true, onDismissTraitCascade: true,
  goToSuggestedLocation: true, dismissSuggestedLocation: true, undoNewestAction: true, toggleActionHidden: true,
  queueSkill: true, cancelSkill: true,
};

/** The effects the family needs outside the stores. */
export interface ClockPanelPort {
  reportWeather: (change: WeatherChange | null) => void;
}

export interface ClockPanelDeps {
  playStore: PlaythroughStore;
  viewStore: GameViewStore;
  port: ClockPanelPort;
  play: PlayContext;
  run: Pick<RunControl, 'runningTurn' | 'entityOffer'>;
}

/** The family over both stores. Each action reads them, the play context and the runner when it runs. */
export const clockPanelOver = (deps: ClockPanelDeps): ClockPanelActions => {
  const { playStore, viewStore, port, play, run } = deps;
  const reads = () => playReadsFrom(playStore.snapshot(), play, run);
  const runner = () => play.read().listRunner;
  const addLog = (text: string) => logTo(playStore, text, 'world', playStore.get('gameTime'));
  const dismissOffer = () => {
    run.entityOffer.current = NO_ENTITY_OFFER;
    viewStore.set('suggestedLocation', null);
  };

  return {
    // Moves the story clock to `target` at once, forward or back, and lists the edit.
    onSetClock: (target) => {
      const from = playStore.get('gameTime');
      const to = clampClockEdit(target, from, mergingClockFrom(playStore.get('actionList')));
      if (sameStoryMinute(from, to, reads().calendar())) return;
      runner()?.act({ kind: 'clock', from, to });
    },
    // Switches a trait on or off, acquiring it first when the player lacks it; the rest follows from the active set.
    onToggleTrait: (traitId, enabled, ownerId, ownerName) => {
      const at = reads();
      const name = traitNameIn(at.gatedWorld(), traitId, at.names().traitName, ownerId) ?? traitId;
      runner()?.act({
        kind: 'trait', trait: { id: traitId, name }, owner: ownerId === null ? null : { id: ownerId, name: ownerName ?? ownerId }, enabled,
      });
    },
    // A mid-game World Option applies at once and lists as a hidden action.
    onChangeWorldOption: (option, value) => {
      const from = optionValue(option, playStore.get('worldOptionValues'));
      if (from === value) return;
      runner()?.act({
        kind: 'option', option: { id: option.id, name: option.name }, from: optionValueRef(option, from), to: optionValueRef(option, value),
      });
    },
    // True when the persona moved or will: it landed, reversed or queued behind a Script Landing.
    onPersonaChange: (ref, name) => {
      const outcome = runner()?.act({
        kind: 'persona',
        from: { id: personaKey(playStore.get('personaRef') ?? { source: 'none' }), name: reads().cast().persona?.entity.name ?? null },
        to: { id: personaKey(ref), name }, ref,
      });
      return outcome === 'landed' || outcome === 'reversed' || outcome === 'queued';
    },
    onDismissTraitCascade: () => playStore.set('traitCascade', null),
    goToSuggestedLocation: () => {
      const target = viewStore.get('suggestedLocation');
      if (!target) return;
      // Read before the move: the followers place under the pins and hides of where the player stood.
      const at = reads();
      const hides = playStore.get('entityHides');
      // The place may have locked since the offer.
      if (!at.inPlay().canEnter(playStore.get('currentLocation')?.id, target.id)) {
        viewStore.set('suggestedLocation', null);
        return;
      }
      changeLocationOver({ playStore, play, run, reportWeather: port.reportWeather }, target, { followersLater: true });
      addLog(i18n.t(($) => $.play.gameView.log.movedTo, { location: target.name }));
      const keepRows = () => keepFollowerRows(playStore, reads);
      if (playStore.get('earlyGo').pending) {
        keepRows();
        // The turn still commits; it joins its replies to this move.
        playStore.set('earlyGo', { pending: true, to: target });
        viewStore.set('suggestedLocation', null);
        return;
      }
      const offer = run.entityOffer.current;
      // A hidden entity stays behind, as an Away one does.
      const comeAlong = offer.comeAlong.filter((id) => hides[id] === undefined);
      if (hasEntityOffer({ comeAlong })) {
        const minute = storyMinute(playStore.get('gameTime'), at.calendar());
        followerBook.applyFollowerState(
          playStore, moveWithPlayer(followerBook.currentBook(playStore), { comeAlong }, target.id, at.positionWorld(minute, target.id)),
        );
      }
      keepRows();
      dismissOffer();
    },
    dismissSuggestedLocation: dismissOffer,
    undoNewestAction: () => { runner()?.undo(); },
    toggleActionHidden: (id) => playStore.set('actionList', (list) => toggleHidden(list, id)),
    queueSkill: (facts) => { runner()?.queue(facts); },
    cancelSkill: (id) => { runner()?.cancel(id); },
  };
};

