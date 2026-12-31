/** Who the names on a stored turn mean. Every reader of a turn's participants, diaries or script diary lines takes one. */
export interface TurnParticipants {
  /** The current name of the character the turn `turnId` stored as `name`. */
  nameNow: (name: string, turnId: string | undefined) => string;
  /** Every name the cast had at the turn's send and at its end. */
  namesAt: (turnId: string) => readonly string[];
}

/** For a reader with no play inputs to resolve a past name from. */
export const namesAsStored: TurnParticipants = { nameNow: (name) => name, namesAt: () => [] };
