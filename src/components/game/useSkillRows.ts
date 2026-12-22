import { useCallback, useMemo, useRef } from 'react';
import { useGameDataOptional } from '@/contexts/GameDataContext';
import { useCalendar, usePlayPage, useViewAppliedTraitValues, useViewed, useViewModifiers } from '@/contexts/usePlayView';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { daypartAt } from '@/lib/gameClock';
import { inPlayOwners } from '@/lib/ownedTraitsInPlay';
import { worldEntitiesOf } from '@/lib/persona';
import { skillPlayOf } from '@/lib/skillPlay';
import { skillRows, type SkillRowView } from '@/lib/skillRows';
import { heldSkills, type SkillPlay } from '@/lib/skillUse';
import { refreshChosenTraits } from '@/lib/traitEffects';
import { traitForceScope, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import { useViewedStatGatesOff } from '@/lib/useInPlayWorld';
import { usePresence } from '@/lib/usePresence';
import { usePlaceholderResolver } from '@/lib/usePlaceholderResolver';
import { usePlayOpening } from '@/lib/usePlayOpening';
import { useResolvedWorld } from '@/lib/useResolvedWorld';
import type { SlotOwner } from '@/lib/bodies';

/** The shown turn's game as a Skill Use reads it. `present` is who is at the shown turn's location. */
function useViewedSkillPlay(present: readonly string[]): SkillPlay {
  const data = useGameDataOptional();
  const personaRef = usePlaythroughSlice('personaRef');
  const { traits, traitGroups, entities: cast, persona, traitEntities, traitLibrary, viewStats, inPlay } = useResolvedWorld();
  const chosen = useViewed('globalTraits');
  const disabledTraitIds = useViewed('disabledTraitIds');
  const ownedTraits = useViewed('ownedTraits');
  const appliedValues = useViewAppliedTraitValues();
  const entityStats = useViewed('entityStats');
  const cooldowns = useViewed('skillCooldowns');
  const now = useViewed('gameTime');
  const weather = useViewed('weather');
  const optionValues = useViewed('worldOptionValues');
  const itemInstances = useViewed('itemInstances');
  const modifiers = useViewModifiers();
  const calendar = useCalendar();
  const opening = usePlayOpening();
  const statGatesOff = useViewedStatGatesOff(inPlay.offStats);
  return useMemo(() => {
    const ref = personaRef ?? { source: 'none' as const };
    const worldCast = worldEntitiesOf(cast, persona);
    // Whoever can hold a Skill: the cast first, then the library's and the unplayed Custom Persona's.
    const holders = [...worldCast, ...(persona ? [persona.entity] : []), ...traitLibrary, ...(data?.entities ?? [])];
    const entities = holders.filter((entity, i) => holders.findIndex((one) => one.id === entity.id) === i);
    const traitState: TraitRuntimeState = {
      traits: refreshChosenTraits(chosen, traits), disabledTraitIds, ownedTraits, appliedValues, stats: viewStats, entityStats,
    };
    const gateWorld: TraitWorld = {
      traits, groups: traitGroups, entities: worldCast, persona: ref, daypart: daypartAt(now, calendar), weather, opening,
      ...(data?.items ? { items: data.items } : {}), itemInstances, options: data?.options, optionValues, statGatesOff,
      ...inPlayOwners({ traits, traitGroups, entities: traitEntities }, personaRef, traitLibrary, ownedTraits),
    };
    return skillPlayOf({
      skills: data?.skills ?? [], persona: ref, entities, present, entityStats, cooldowns, now, traits: traitState, gateWorld,
      grants: {
        traits: traitForceScope(traitState, gateWorld), instances: itemInstances ?? [], ledger: modifiers,
        items: data?.items ?? [], effects: data?.effects ?? [],
      },
    });
  }, [
    data?.skills, data?.items, data?.effects, modifiers, data?.options, data?.entities, personaRef, cast, persona, present, entityStats, cooldowns, now, chosen, traits,
    disabledTraitIds, ownedTraits, appliedValues, viewStats, traitGroups, calendar, weather, opening, itemInstances, optionValues,
    statGatesOff, traitEntities, traitLibrary,
  ]);
}

/** Every Skill the player or a listed entity holds, as the panels list it, on the page on show. */
export function useSkillRows() {
  const data = useGameDataOptional();
  const { currentPage, isViewingPast } = usePlayPage();
  const { lookAround } = usePresence(isViewingPast ? currentPage : undefined);
  const present = useStableIds(lookAround.map((row) => row.entity.id));
  const play = useViewedSkillPlay(present);
  const resolve = usePlaceholderResolver();

  // The world's own definitions, so no one's live stats are named. A hidden definition wins.
  const worldStat = useCallback((statId: string) => {
    const defs = [data?.stats ?? [], ...(data?.entities ?? []).map((entity) => entity.stats ?? [])]
      .flat().filter((stat) => stat.id === statId);
    return defs.find((stat) => stat.hidden) ?? defs[0];
  }, [data?.stats, data?.entities]);

  /** The rows of the player, or of the entity `entityId` they don't play. */
  const rowsOf = useCallback((entityId: string | null, text: (raw: string) => string = resolve): SkillRowView[] => {
    const user: SlotOwner = entityId === null ? { kind: 'you' } : { kind: 'entity', id: entityId };
    const stranger = lookAround.some((row) => row.entity.id === entityId && !row.met);
    return skillRows(user, play, { text, worldStat, stranger });
  }, [play, resolve, worldStat, lookAround]);

  const holdsSkills = useCallback((entityId: string) => heldSkills({ kind: 'entity', id: entityId }, play).length > 0, [play]);

  return { rowsOf, holdsSkills };
}

/** `ids` as the same array while its ids stay the same. */
function useStableIds(ids: string[]): string[] {
  const kept = useRef(ids);
  if (kept.current.join('\u0000') !== ids.join('\u0000')) kept.current = ids;
  return kept.current;
}
