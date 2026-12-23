/** The use a Test Code run of a Skill's script reads, from what the author picked beside the button. */
import type { SlotOwner } from './bodies';
import { idsAt, positionsIn } from './entityPlaces';
import { authoringFoldOf, type OpeningFoldWorld } from './openingState';
import { inCast } from './owners';
import type { UnitHome } from './sandboxSnapshot';
import { entityOwner, targetsOf, YOU } from './skillUse';
import type { SkillUseArgs } from './triggerArgs';
import type { PersonaRef } from '@/types';

/** The picks beside Test Code. An absent user is the player, and an absent target is the user. */
export interface SkillTestPick {
  userId?: string;
  targetId?: string;
  hit: boolean;
}

// Test Code plays no persona.
// eslint-disable-next-line no-restricted-syntax -- a persona source id
const NO_PERSONA: PersonaRef = { source: 'none' };

/** The player's id in a pick. */
export const PLAYER_PICK = YOU.kind;

/** The user and target `pick` names in `world`. An id the world no longer has reads as absent. */
export function pickedIds({ userId, targetId }: SkillTestPick, world: OpeningFoldWorld): { userId: string; targetId: string } {
  const known = (id: string | undefined) => (id === PLAYER_PICK || (world.entities ?? []).some((entity) => entity.id === id) ? id : undefined);
  const user = known(userId) ?? PLAYER_PICK;
  return { userId: user, targetId: known(targetId) ?? user };
}

/** Everyone at the turn-one place. */
function presentAtStart(world: OpeningFoldWorld): string[] {
  const { state, book } = authoringFoldOf(world);
  const cast = (world.entities ?? []).filter((entity) => inCast(entity, NO_PERSONA));
  return idsAt(state.places?.location?.id, cast, positionsIn(book));
}

/** `home` with the picked user, and the `args` its script reads. */
export function skillTestUse(
  home: Extract<UnitHome, { kind: 'skill' }>, pick: SkillTestPick, world: OpeningFoldWorld,
): { home: UnitHome; skillUse: SkillUseArgs } {
  const entities = world.entities ?? [];
  const ownerOf = (id: string): SlotOwner => (id === PLAYER_PICK ? YOU : entityOwner(id));
  const picked = pickedIds(pick, world);
  const user = ownerOf(picked.userId);
  const target = world.skills?.find((skill) => skill.id === home.skill.id)?.target ?? 'self';
  const targets = target === 'one' ? [ownerOf(picked.targetId)]
    : targetsOf(user, { target }, [], { persona: NO_PERSONA, entities, present: target === 'everyone' ? presentAtStart(world) : [] });
  return { home: { ...home, user }, skillUse: { by: 'story', targets, hit: pick.hit } };
}
