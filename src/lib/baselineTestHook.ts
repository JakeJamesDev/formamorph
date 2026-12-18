import { useEffect, useRef } from "react";
import type { ChatMessage } from "@/types";
import type { RunControl } from "./gameActions/runControl";
import type { GameViewStore } from "./gameViewState";
import type { SliceAccess } from "./sliceStore";
import type { PlaythroughState } from "./playthroughState";
import { parseTurnContent } from "./turnDigest";
import { getParityFixture, startParityRecording, stopParityRecording } from "./turnPipeline/parityRecorder";

type SendAction = (action: string) => Promise<void>;

/**
 * DEV-only browser hook for the baseline test harness (`testing/baseline/harness`). Exposes
 * `window.__baseline` so an automation script can drive the fixed action script and read the AI-context dump
 * without fragile DOM waits:
 *   - `runScript(actions)` runs each action through the turn's send. Before the next one it waits for the view to
 *     commit the finished turn, so the effects between turns (the background passes) see it, as in play.
 *   - `getDebugTurns()` returns the current AI-context turns (the same array the Export button downloads).
 *   - `getNarrations()` returns each stored turn's id and narration, the text the Mention Reading reads.
 *   - `isTurnRunning()` and `isGameStarted()` let a script wait out a turn the game started on its own (an
 *     Opening Narration) before it sends the next action. A partial regenerate counts as a running turn.
 *   - `startParityRecording(info)` / `finishParityRecording()` capture the Turn Pipeline parity fixture —
 *     the ordered request sequence the turn emits, recorded at the request seam.
 *
 * `import.meta.env.DEV` guards the body, so production builds dead-code-eliminate it (no `__baseline` ships).
 * Call it after the view's effects that read a settled turn: effects run in order, so they have run by its own.
 */
export function useBaselineTestHook(
  send: SendAction,
  run: Pick<RunControl, 'abortController'>,
  view: Pick<GameViewStore, 'get'>,
  play: Pick<SliceAccess<PlaythroughState>, 'get'>,
  rendered: { history: readonly ChatMessage[]; waiting: boolean },
): void {
  // The history of the last commit with no turn running, and the waits on it.
  const settledHistory = useRef<readonly ChatMessage[] | null>(null);
  const settleWaits = useRef(new Set<() => void>());
  useEffect(() => {
    if (!import.meta.env.DEV || rendered.waiting) return;
    settledHistory.current = rendered.history;
    for (const check of [...settleWaits.current]) check();
  });

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __baseline?: unknown };
    w.__baseline = {
      getDebugTurns: () => view.get('debugTurns'),
      getNarrations: () => play.get('fullMessageHistory').flatMap((message) => {
        if (message.role !== "assistant") return [];
        const turn = parseTurnContent(message.content);
        return turn?.turnId ? [{ turnId: turn.turnId, narration: turn.narration ?? "" }] : [];
      }),
      isTurnRunning: () => run.abortController.current !== null,
      isGameStarted: () => play.get('isGameStarted'),
      startParityRecording: (info: { label?: string; world?: string }) => startParityRecording(info),
      finishParityRecording: () => {
        stopParityRecording();
        return getParityFixture(new Date().toISOString());
      },
      runScript: async (actions: string[]) => {
        const settled = () => new Promise<void>((resolve) => {
          const check = () => {
            if (play.get('isWaitingForAI') || settledHistory.current !== play.get('fullMessageHistory')) return;
            settleWaits.current.delete(check);
            resolve();
          };
          settleWaits.current.add(check);
          check();
        });
        for (const a of actions) {
          await send(a);
          await settled();
        }
      },
    };
    return () => {
      stopParityRecording();
      delete (w as { __baseline?: unknown }).__baseline;
    };
  }, [send, run, view, play]);
}
