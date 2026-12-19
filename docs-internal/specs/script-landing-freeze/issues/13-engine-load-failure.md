# 13: Engine Load Failure

Status: ready-for-agent
Source: close review 2026-12-19: a QuickJS engine that fails to load inside the Worker reaches each run as a plain Script error, not as a sandbox failure.
Blocked by: 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: a failure kind the per-script catch swallows lands a partial chain silently; the fix crosses the Worker channel.

**What to build:** When a QuickJS engine fails to load inside the Script Worker, the game treats it as a sandbox failure, exactly as a Worker crash. Today the Worker caches the rejected load and replies with an ordinary error per run, so each Script fails on its own, the chain keeps landing, and no fresh Worker ever starts. The spec's failure rule says: "A Worker that fails to start or crashes mid-run yields a failure kind that the per-script catch does not swallow." Story 25: a broken Worker is never mistaken for a world with fewer Scripts.

- [ ] An engine load failure, sync or Asyncify, reaches the main thread as `SandboxFailed`: the Timing's chain lands nothing, the turn keeps its story, and one toast shows, as for a crash.
- [ ] The failed load is not cached for good: the next run retries the load (in a fresh Worker or a fresh load), so a passing network fault does not break Scripts until reload.
- [ ] A `messageerror` on the channel also yields `SandboxFailed`, not a plain error.
- [ ] Tests force each failure (sync load, Asyncify load, `messageerror`) and prove the guard bites: with the fix removed, each test fails.

For you: none beyond the spec's other checks; the forced failures are unit-tested.
