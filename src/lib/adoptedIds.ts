import { editsUnderMovedNames, idUnder, movedName, movedNames, onlyHolderIn, underMovedNames, withIdsFor, type Named } from './characterIds';
import { parseTurnContent, serializeTurnContent } from './turnDigest';
import { idToFill, savedIdsOf } from './turnNameLookup';
import type { TurnTextEdits } from './turnTextEdits';
import type { AITurnResult, ChatMessage, Entity, SceneEntity } from '@/types';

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

/** Each turn of `history` at its place, and whether a turn after a place introduced a character. */
function turnsIn(history: readonly ChatMessage[], sourceTurnOf: AdoptingCast['sourceTurnOf']) {
  const turns = history.map((message) => (message.role === 'assistant' ? parseTurnContent(message.content) : null));
  const placeOf = new Map(turns.flatMap((turn, at) => (turn?.turnId ? [[turn.turnId, at]] : [])));
  return { turns, isLater: (id: string, at: number) => (placeOf.get(sourceTurnOf(id) ?? '') ?? -1) > at };
}

/** Every name `turn` holds, the player's diary edits on it among them. */
const namesOn = (turn: AITurnResult, edits: TurnTextEdits | undefined): string[] => [
  ...(turn.entities ?? []), ...Object.keys(turn.diaries ?? {}), ...Object.keys(turn.codeDiaries ?? {}),
  ...Object.keys((turn.turnId && edits?.[turn.turnId]?.diaries) || {}),
];

/** What the load fill reads of the save beside the cast. */
export interface FillSources extends AdoptingCast {
  /** The on-screen names of the turn on `page`. */
  onScreen: (page: number) => readonly string[];
  /** The cast's names at the end of the turn on `page`, then at its send. */
  castThen: (page: number) => readonly (readonly Named[])[];
}

/**
 * `history` with a map on each turn that has none, from an older version of the app. A name with no certain character
 * gets null. On the last turn, a name that matches nobody stays out of the map, so it can still get a description.
 */
export function withFilledIds(history: ChatMessage[], { onScreen, castThen, edits, ...cast }: FillSources): ChatMessage[] {
  const { turns, isLater } = turnsIn(history, cast.sourceTurnOf);
  const { given } = savedIdsOf(history);
  const last = turns.findLastIndex((turn) => turn !== null);
  return history.map((message, at) => {
    const turn = turns[at];
    if (!turn || turn.characterIds) return message;
    const page = Math.ceil(at / 2);
    const characterIds: Record<string, string | null> = {};
    const names = new Set([...namesOn(turn, edits), ...onScreen(page)]);
    const lookup = { ...cast, given, castThen: names.size ? castThen(page) : [], isLater: (id: string) => isLater(id, at) };
    for (const name of names) {
      const found = idToFill(name, lookup);
      if (typeof found === 'object') characterIds[name] = found.id;
      else if (found === 'nobody' && at !== last) characterIds[name] = null;
    }
    return { ...message, content: serializeTurnContent({ ...turn, characterIds }) };
  });
}

/**
 * `history` with an id for each name that has none in the cast, where exactly one character has the same name now. A
 * character that a turn introduced takes names on that turn and later ones only. A turn without the map stays as it is.
 */
export function withAdoptedIds(history: ChatMessage[], { named, isHeld, sourceTurnOf, edits }: AdoptingCast): ChatMessage[] {
  const holderOf = onlyHolderIn(named);
  const { turns, isLater } = turnsIn(history, sourceTurnOf);
  let changed = false;
  const next = history.map((message, at) => {
    const turn = turns[at];
    if (!turn?.characterIds) return message;
    const ids: Record<string, string | null> = { ...turn.characterIds };
    let adopted = false;
    for (const name of new Set([...Object.keys(ids), ...namesOn(turn, edits)])) {
      const id = idUnder(ids, name);
      if (typeof id === 'string' && isHeld(id)) continue;
      const holder = holderOf(name);
      if (holder === undefined || isLater(holder, at)) continue;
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
