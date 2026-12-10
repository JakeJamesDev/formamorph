# 04: Fail Visibly, Never On The Main Thread

Status: ready-for-agent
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

- [ ] A runner test sends edits during a slow pass and shows one request in flight and the latest world sent next.
- [ ] A runner test shows a stale ticket's failure never reaches the result.
- [ ] A runner test with a worker that dies, and one that fails to load, gives the failed state, and no pass runs in-thread. The existing test that asserts the main-thread fallback now asserts the failed state.
- [ ] A test shows a failed pass never throws into the World Editor's render.
- [ ] A test shows Check Again and the next edit each start a new worker that gets the full world.
- [ ] A test shows the failed state keeps the last byte count.
- [ ] The teardown tests pass unchanged.
- [ ] Frames of the failed state in the Issues list, light and dark, at 1280 px: `.scratch/frames/failed-state-light.png`, `.scratch/frames/failed-state-dark.png`.
- [ ] A changelog fragment names the change: a broken check shows an error with Check Again instead of freezing the editor.

For you: in the Issues list's failed state, check that the error line reads clearly and Check Again sits where you expect.
