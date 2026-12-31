import { sameCharacterName } from './entityMatch';
import { nameKey } from './nameKey';

/** Where a name comes from when the turn did not store it as a participant: `mentions` for one Character Mentions adds,
 *  `scene` for a row of its on-screen list. */
export type NameSource = 'mentions' | 'scene';

/** Who the names on a stored turn mean. Every reader of a turn's participants, diaries or script diary lines takes one. */
export interface TurnParticipants {
  /** The current name of the character that `name` means on the turn `turnId`; `name` when it means nobody. */
  nameNow: (name: string, turnId: string | undefined, from?: NameSource) => string;
  /** The id of that character; undefined when the name means nobody. */
  idOf: (name: string, turnId: string | undefined, from?: NameSource) => string | undefined;
  /** Whether the name can be a new character, who is due for a description. */
  isNew: (name: string, turnId: string | undefined, from?: NameSource) => boolean;
  /** Whether the name was a character's who is deleted now. */
  isDeleted: (name: string, turnId: string | undefined, from?: NameSource) => boolean;
}

/** For a reader with no play inputs to resolve a past name from. */
export const namesAsStored: TurnParticipants = {
  nameNow: (name) => name, idOf: () => undefined, isNew: () => true, isDeleted: () => false,
};

/** A character as a reader asks for it. Without an id, its current name finds it. */
export interface CharacterRef {
  id?: string;
  name: string;
}

export const refOf = (who: string | CharacterRef): CharacterRef => (typeof who === 'string' ? { name: who } : who);

/** Whether two refs are one character: by id when both have one, else by name, ignoring case. */
export const sameCharacter = (a: CharacterRef, b: CharacterRef): boolean =>
  (a.id !== undefined && b.id !== undefined ? a.id === b.id : nameKey(a.name) === nameKey(b.name));

/** `sameCharacter`, or a looser match of the names. */
export const sameOrLooserCharacter = (a: CharacterRef, b: CharacterRef): boolean => sameCharacter(a, b) || sameCharacterName(a.name, b.name);

/** The character `name` means on `turnId`, as a ref. */
export const refOn = (participants: TurnParticipants, name: string, turnId: string | undefined, from?: NameSource): CharacterRef => {
  const id = participants.idOf(name, turnId, from);
  return { ...(id !== undefined && { id }), name: participants.nameNow(name, turnId, from) };
};

/** `refOn`, or undefined for a deleted character. */
export const characterOn = (participants: TurnParticipants, name: string, turnId: string | undefined, from?: NameSource): CharacterRef | undefined =>
  (participants.isDeleted(name, turnId, from) ? undefined : refOn(participants, name, turnId, from));
