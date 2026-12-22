import { hashUnit } from '@/lib/contentHash';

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
  hashUnit([seed, turn, userId, skillId]) * 100;
