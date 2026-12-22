import { contentHash } from '@/lib/contentHash';

/** `contentHash` holds 53 bits. */
const HASH_RANGE = 2 ** 53;

/** What one Skill Use's roll comes from. */
export interface SkillRollSource {
  /** The Playthrough Seed. */
  seed: string;
  /** The turn number. */
  turn: number;
  /** The user's id in the Modifier ledger. */
  userId: string;
  skillId: string;
}

/** The roll of one Skill Use, from 0 up to but not including 100. The same source always gives the same roll. */
export const skillRoll = ({ seed, turn, userId, skillId }: SkillRollSource): number =>
  (parseInt(contentHash(JSON.stringify([seed, turn, userId, skillId])), 36) / HASH_RANGE) * 100;
