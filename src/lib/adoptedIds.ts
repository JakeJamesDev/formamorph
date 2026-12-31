import { editsUnderMovedNames, idUnder, movedName, movedNames, onlyHolderIn, underMovedNames, withIdsFor } from './characterIds';
import { parseTurnContent, serializeTurnContent } from './turnDigest';
import type { TurnTextEdits } from './turnTextEdits';
import type { ChatMessage, Entity, SceneEntity } from '@/types';

/** What adoption reads of the playthrough. */
export interface AdoptingCast {
  /** Every character the playthrough holds whose name is known. */
  named: readonly Pick<Entity, 'id' | 'name'>[];
  isHeld: (id: string) => boolean;
  /** The turn that introduced a runtime character. */
  sourceTurnOf: (id: string) => string | undefined;
  edits?: TurnTextEdits;
}

/** Whether a turn after `turnId` introduced a character, whose source turn is `sourceTurnId`. A re-roll of that turn drops
 *  the character, so `turnId` keeps no id for it. */
export function isIntroducedAfter(history: readonly ChatMessage[], turnId: string | undefined, sourceTurnId: string | undefined): boolean {
  if (sourceTurnId === undefined || sourceTurnId === turnId) return false;
  const ids = history.map((message) => (message.role === 'assistant' ? parseTurnContent(message.content)?.turnId : undefined));
  return ids.lastIndexOf(sourceTurnId) > ids.lastIndexOf(turnId);
}

/**
 * `history` with an id for each name that has none in the cast, where exactly one character has the same name now. A
 * character that a turn introduced takes names on that turn and later ones only. A turn without the map stays as it is.
 */
export function withAdoptedIds(history: ChatMessage[], { named, isHeld, sourceTurnOf, edits }: AdoptingCast): ChatMessage[] {
  const holderOf = onlyHolderIn(named);
  const turns = history.map((message) => (message.role === 'assistant' ? parseTurnContent(message.content) : null));
  const placeOf = new Map(turns.flatMap((turn, at) => (turn?.turnId ? [[turn.turnId, at]] : [])));
  let changed = false;
  const next = history.map((message, at) => {
    const turn = turns[at];
    if (!turn?.characterIds) return message;
    const ids: Record<string, string | null> = { ...turn.characterIds };
    let adopted = false;
    const names = [
      ...Object.keys(ids), ...(turn.entities ?? []), ...Object.keys(turn.diaries ?? {}), ...Object.keys(turn.codeDiaries ?? {}),
      ...Object.keys((turn.turnId && edits?.[turn.turnId]?.diaries) || {}),
    ];
    for (const name of new Set(names)) {
      const id = idUnder(ids, name);
      if (typeof id === 'string' && isHeld(id)) continue;
      const holder = holderOf(name);
      if (holder === undefined || (placeOf.get(sourceTurnOf(holder) ?? '') ?? -1) > at) continue;
      ids[name] = holder;
      adopted = true;
    }
    if (!adopted) return message;
    changed = true;
    return { ...message, content: serializeTurnContent({ ...turn, characterIds: ids }) };
  });
  return changed ? next : history;
}

/** What holds the names of the turn that lands. */
export interface TurnNames {
  history: ChatMessage[];
  edits: TurnTextEdits;
  rows: SceneEntity[];
}

/**
 * The latest turn's names as its end leaves them: each character it has an id for goes under its name of now, with its
 * diaries, its script diary lines, the player's edits and its on-screen row. `cast` holds the names the rows came with.
 */
export function namesAtEnd({ history, edits, rows }: TurnNames, cast: AdoptingCast['named'], now: AdoptingCast['named']): TurnNames {
  const last = history.at(-1);
  const turn = last?.role === 'assistant' ? parseTurnContent(last.content) : null;
  if (!turn?.turnId || !turn.characterIds) return { history, edits, rows };
  const characterIds = withIdsFor(turn.characterIds, rows.map(({ name }) => name), cast);
  const moves = movedNames(characterIds, now);
  const content = serializeTurnContent({ ...turn, ...underMovedNames({ ...turn, characterIds }, moves) });
  return {
    history: [...history.slice(0, -1), { ...last!, content }],
    edits: editsUnderMovedNames(edits, turn.turnId, moves),
    rows: rows.map((row) => ({ ...row, name: movedName(moves, row.name) })),
  };
}
