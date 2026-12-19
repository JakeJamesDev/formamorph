# 13: Engine Load Failure

Status: ready-for-human
Source: close review 2026-12-19: a QuickJS engine that fails to load inside the Worker reaches each run as a plain Script error, not as a sandbox failure.
Blocked by: 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: a failure kind the per-script catch swallows lands a partial chain silently; the fix crosses the Worker channel.

**What to build:** When a QuickJS engine fails to load inside the Script Worker, the game treats it as a sandbox failure, exactly as a Worker crash. Today the Worker caches the rejected load and replies with an ordinary error per run, so each Script fails on its own, the chain keeps landing, and no fresh Worker ever starts. The spec's failure rule says: "A Worker that fails to start or crashes mid-run yields a failure kind that the per-script catch does not swallow." Story 25: a broken Worker is never mistaken for a world with fewer Scripts.

- [x] An engine load failure, sync or Asyncify, reaches the main thread as `SandboxFailed`: the Timing's chain lands nothing, the turn keeps its story, and one toast shows, as for a crash. `scriptSandbox.engineLoad.test.ts` "fails a sync/async run as the sandbox failing"; the landing and toast take any `SandboxFailed` through the crash path, which `scriptLanding.workerFailure.test.ts` already covers.
- [x] The failed load is not cached for good: the next run retries the load (in a fresh Worker or a fresh load), so a passing network fault does not break Scripts until reload. Fresh load in the same Worker (spec-session Q1); same tests, plus "loads again at the first run after a preload that failed".
- [x] A `messageerror` on the channel also yields `SandboxFailed`, not a plain error. `scriptSandbox.test.ts` "fails every waiting run as the sandbox failing when a reply cannot be read"; the sandbox client drops the Worker on it (Q2).
- [x] Tests force each failure (sync load, Asyncify load, `messageerror`) and prove the guard bites: with the fix removed, each test fails. 11 mutations (reset removed, retry back to `getQuickJS`, reply kind removed, name-string mapping, no Worker drop, and more), each killed; restores checked by content.

For you: none beyond the spec's other checks; the forced failures are unit-tested.

## Landed

**Not verified**
- Nothing unticked. No real network fault was forced in a browser; the load failures are mocked at the QuickJS loaders.

**For you**
- none beyond the spec's other checks; the forced failures are unit-tested.

Review: both reviewer agents ran (high effort). Folded in: name test also covers `EngineLoadFailed`, a test that the other engine keeps running, one shared `engineLoader`, `loadFailed` as a plain message.

Gate note: `statCodeExecutor.preludeCost.test.ts` failed three gate runs while each runner loaded its own sync module (1.65x and 1.88x against a 1.5x limit; a 10,000-entry read timed out). The sync engine now loads through the shared `getQuickJS()` first, as before, and the gates passed. Margins stay thin under gate load: 1.45x of 1.5x, and 936 ms of the 1,000 ms run budget.
