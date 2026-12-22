import { useCallback, useMemo, useState } from 'react';
import { randomUUID } from '@/lib/uuid';
import type { SkillBenchProps } from './benchProps';
import type { BenchLens } from './lens';
import { buildSkillBench, EMPTY_SKILL_BENCH, sessionAfterUse, startSkillBench, type SkillBenchPick, type SkillBenchSession, type SkillBenchWorld } from './skillBench';

const freshSession = (world: SkillBenchWorld, lens: BenchLens): SkillBenchSession => startSkillBench(world, lens, randomUUID());

/**
 * The Skills instrument's state: the picks, and the uses made since the last fresh game. The uses stay across tab
 * switches; a change to `world` or `lens` starts over the next time the instrument is `live`.
 */
export function useSkillBench(world: SkillBenchWorld, lens: BenchLens, live: boolean): SkillBenchProps {
  const [pick, setPick] = useState<SkillBenchPick>({});
  const [session, setSession] = useState<SkillBenchSession | null>(null);
  const current = !!session && session.world === world && session.lens === lens;
  if (live && !current) setSession(freshSession(world, lens));
  const data = useMemo(
    () => (live && session && current ? buildSkillBench(session, pick) : EMPTY_SKILL_BENCH), [live, session, current, pick],
  );
  return {
    data,
    // A new user has other Skills, so the later picks fall back to the first on offer.
    onUserChange: useCallback((userId: string) => setPick({ userId }), []),
    onSkillChange: useCallback((skillId: string) => setPick((prev) => ({ ...prev, skillId })), []),
    onTargetChange: useCallback((targetId: string) => setPick((prev) => ({ ...prev, targetId })), []),
    onUse: useCallback(() => setSession((prev) => prev && sessionAfterUse(prev, pick)), [pick]),
    onStartOver: useCallback(() => setSession((prev) => prev && freshSession(prev.world, prev.lens)), []),
  };
}
