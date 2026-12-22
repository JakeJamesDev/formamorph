/** Skill cooldowns: when each holder can use each Skill again, on the story clock. Holder ids are the Modifier ledger's. Pure. */
import type { SkillCooldowns } from '@/types';

/** One cooldown a Skill Use starts. */
export interface SkillCooldownStart {
  holderId: string;
  skillId: string;
  /** The `gameTime` the Skill is ready at. */
  readyAt: number;
}

/** Hours, far under a second: what the clock's added steps can fall short of an exact time. */
const ROUNDING = 1e-6;

/** Whether a cooldown still runs at `now`. It is ready at its exact time. */
const runs = (readyAt: number, now: number): boolean => now < readyAt - ROUNDING;

/** Story hours until `holderId` can use `skillId` again; 0 = ready. */
export function cooldownLeft(cooldowns: SkillCooldowns | undefined, holderId: string, skillId: string, now: number): number {
  const readyAt = cooldowns?.[holderId]?.[skillId];
  return readyAt !== undefined && runs(readyAt, now) ? readyAt - now : 0;
}

/** `cooldowns` with `start` in it. */
export const withCooldown = (cooldowns: SkillCooldowns, { holderId, skillId, readyAt }: SkillCooldownStart): SkillCooldowns =>
  ({ ...cooldowns, [holderId]: { ...cooldowns[holderId], [skillId]: readyAt } });

/** `cooldowns` without those `now` has reached, and without a holder left with none; the same map when none ended. */
export function withoutEndedCooldowns(cooldowns: SkillCooldowns, now: number): SkillCooldowns {
  const all = Object.values(cooldowns).flatMap((own) => Object.values(own));
  if (all.every((readyAt) => runs(readyAt, now))) return cooldowns;
  return Object.fromEntries(Object.entries(cooldowns).flatMap(([holderId, own]) => {
    const left = Object.entries(own).filter(([, readyAt]) => runs(readyAt, now));
    return left.length ? [[holderId, Object.fromEntries(left)]] : [];
  }));
}
