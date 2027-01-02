import { storedUnder } from '@/lib/characterIds';
import { nameKey } from '@/lib/nameKey';
import { characterOn, type TurnParticipants } from '@/lib/turnParticipants';
import type { CharacterIds, SceneEntity } from '@/types';

/** Normalize a snapshot's `visibleEntities`: legacy saves stored a bare `string[]` of names; those become
 *  `{ name, revealed: true }` (a name that was in the old list had, by construction, been shown already). */
export function normalizeVisibleEntities(raw: unknown): SceneEntity[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((e) =>
    typeof e === 'string' ? { name: e, revealed: true } : (e as SceneEntity),
  );
}

/** The on-screen list of the turn `turnId` by the names of now. A deleted character is left out. */
export const sceneRowsNow = (rows: readonly SceneEntity[], turnId: string | undefined, participants: TurnParticipants): SceneEntity[] =>
  normalizeVisibleEntities(rows).flatMap((row) => {
    const character = characterOn(participants, row.name, turnId, 'scene');
    return character ? [{ ...row, name: character.name }] : [];
  });

/** `rows`, by the names of now, as a turn with `ids` stores them, and its ids with theirs. Two rows under one name become one. */
export function sceneRowsUnder(
  ids: CharacterIds, rows: readonly SceneEntity[], holderOf: (name: string) => string | undefined,
): { rows: SceneEntity[]; ids: CharacterIds } {
  let next = ids;
  const stored = new Map<string, SceneEntity>();
  for (const row of rows) {
    const under = storedUnder(next, [row.name], holderOf);
    next = under.ids;
    const [name] = under.names;
    const same = stored.get(nameKey(name));
    stored.set(nameKey(name), same ? { ...same, revealed: same.revealed || row.revealed } : { ...row, name });
  }
  return { rows: [...stored.values()], ids: next };
}
