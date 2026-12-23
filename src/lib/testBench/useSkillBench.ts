import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EditorPromptRun } from '@/lib/editorScriptPrompts';
import { useEditorPromptRun } from '@/lib/useEditorPromptRun';
import { randomUUID } from '@/lib/uuid';
import type { SkillBenchProps } from './benchProps';
import type { BenchLens } from './lens';
import {
  buildSkillBench, EMPTY_SKILL_BENCH, sessionAfterUse, startSkillBench, type SkillBenchOutcome, type SkillBenchPick, type SkillBenchSession,
  type SkillBenchUse, type SkillBenchWorld,
} from './skillBench';

const freshSession = (world: SkillBenchWorld, lens: BenchLens): SkillBenchSession => startSkillBench(world, lens, randomUUID());

/** `use` with what its scripts told the player. */
const withTells = (use: SkillBenchUse, { notes }: EditorPromptRun): SkillBenchUse => ({ ...use, notes: [...use.notes, ...notes] });

/**
 * The Skills instrument's state: the picks, and the uses made since the last fresh game. The uses stay across tab
 * switches; a change to `world` or `lens` starts over the next time the instrument is `live`.
 */
export function useSkillBench(world: SkillBenchWorld, lens: BenchLens, live: boolean): SkillBenchProps {
  const [pick, setPick] = useState<SkillBenchPick>({});
  const [session, setSession] = useState<SkillBenchSession | null>(null);
  const { store: prompts, open, close, isCurrent } = useEditorPromptRun();
  const current = !!session && session.world === world && session.lens === lens;
  if (live && !current) setSession(freshSession(world, lens));
  // A new session, or a hidden instrument, waits for no use.
  useEffect(() => close, [world, lens, live, close]);
  const data = useMemo(
    () => (live && session && current ? buildSkillBench(session, pick) : EMPTY_SKILL_BENCH), [live, session, current, pick],
  );
  const onUse = useCallback(async () => {
    if (!session || prompts) return;
    const run = open();
    try {
      const next = await sessionAfterUse(session, pick, { prompts: run.host, stopped: () => !isCurrent(run) });
      if (!isCurrent(run) || next === session) return;
      const [use, ...before] = next.uses;
      setSession({ ...next, uses: [withTells(use, run), ...before] });
    } finally {
      if (isCurrent(run)) close();
    }
  }, [session, pick, prompts, open, close, isCurrent]);
  return {
    data,
    prompts,
    // A new user has other Skills, so the later picks fall back to the first on offer.
    onUserChange: useCallback((userId: string) => setPick(({ outcome }) => ({ userId, outcome })), []),
    onSkillChange: useCallback((skillId: string) => setPick((prev) => ({ ...prev, skillId })), []),
    onTargetChange: useCallback((targetId: string) => setPick((prev) => ({ ...prev, targetId })), []),
    onOutcomeChange: useCallback((outcome: SkillBenchOutcome) => setPick((prev) => ({ ...prev, outcome })), []),
    onUse,
    onStartOver: useCallback(() => {
      close();
      setSession((prev) => prev && freshSession(prev.world, prev.lens));
    }, [close]),
  };
}
