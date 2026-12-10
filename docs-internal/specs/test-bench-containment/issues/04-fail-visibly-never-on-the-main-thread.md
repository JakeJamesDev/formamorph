# 04: Fail Visibly, Never On The Main Thread

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: concurrency in the Bench runner (single flight, stale tickets, teardown), and a For you line for the new failed state.

## What to build

When the Bench worker dies or fails to load, the Issues list shows an error line and a Check Again button, and the World Editor stays usable. No pass runs on the main thread while a Worker exists.

- **Single flight.** At most one request is in flight. An edit during a pass replaces the queued world. When the pass settles, the runner sends the latest world if it changed. A result or failure for a stale ticket is dropped, never shown and never thrown.
- **No main-thread rerun.** A worker failure returns a failed result. The in-thread pass is used only when Worker is undefined (Q7).
- **Failed state.** The Bench pass result gains a failed state. The Issues list and the count badge show it as an error line with Check Again, in place of "Checking..." (Q3). The pass never throws into render.
- **Retry.** The next world edit retries with a new worker. Check Again also reruns with a new worker.
- **Bytes.** The failed state keeps the last known byte count, so the Media size meter and the world size check still report.
- After teardown, a rejected pass is dropped quietly, as today.
- Write the error line's copy from the Writing Guide.

## Acceptance criteria

- [x] A runner test sends edits during a slow pass and shows one request in flight and the latest world sent next. `useBenchPass.failure.test.tsx`, "keeps one request in flight…"; mutation-tested by sending every request at once.
- [x] A runner test shows a stale ticket's failure never reaches the result. "drops a stale pass’s failure…"; mutation-tested by delivering stale outcomes.
- [x] A runner test with a worker that dies, and one that fails to load, gives the failed state, and no pass runs in-thread. The existing test that asserts the main-thread fallback now asserts the failed state. The `it.each` on dies / fails to load / reports an error, counting in-thread passes; `useBenchPass.test.ts` "shows the failed state when the worker fails to load…". Mutation-tested by restoring the fallback.
- [x] A test shows a failed pass never throws into the World Editor's render. "never throws into render when a pass fails" (worker) and "shows the failed state for a pass that breaks…" (in-thread), each under an error boundary around the hook the editor calls.
- [x] A test shows Check Again and the next edit each start a new worker that gets the full world. "retries the next edit…" and "Check Again shows Checking, then…"; mutation-tested by dropping the patcher reset.
- [x] A test shows the failed state keeps the last byte count. "keeps the last byte count through a failure"; mutation-tested.
- [x] The teardown tests pass unchanged. Per the spec session's ruling, only the in-flight count changed from 2 to 1; every other assertion is unchanged and passes.
- [x] Frames of the failed state in the Issues list, light and dark, at 1280 px: `.scratch/frames/failed-state-light.png`, `.scratch/frames/failed-state-dark.png`. Playwright, 1280 × 800, the Bench panel on a world named `__benchFail`.
- [x] A changelog fragment names the change: a broken check shows an error with Check Again instead of freezing the editor. `docs-internal/changelog.d/test-bench-containment-04.md`.

For you: in the Issues list's failed state, check that the error line reads clearly and Check Again sits where you expect.

## Landed

**Not verified**
- None.

**For you**
- For you: in the Issues list's failed state, check that the error line reads clearly and Check Again sits where you expect.
  - In a dev build, name a world `__benchFail` to fail the whole pass. Frames: `.scratch/test-bench-containment-04/frames/failed-state-light.png`, `.scratch/test-bench-containment-04/frames/failed-state-dark.png`.
- Approve the flask's failed dot color: destructive red, in the count's corner place, with the tip "Couldn’t check this world for issues. Open the Test Bench to check again." The spec session ruled the color goes to you.
- After Check Again, the list shows "Checking…" and hides the rows raised outside the pass until the retry lands, as on first load. Judge whether that reads well.

**Notes for ticket 05**
- `retry()` does nothing while a pass is in flight. A worker that hangs with no `error` event holds single flight until ticket 05's timeout resolves the executor to null.
- Check Again must also clear the skip set; `retry()` is the place.
