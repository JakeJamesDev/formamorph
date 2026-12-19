# 11: Sandbox Worker

Status: ready-for-human
Blocked by: 02, 05, 10
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: concurrency across the Worker channel and the landing's failure rule.

**What to build:** The sandbox runs in a Web Worker with both engines, so Script work never competes with drawing (Stage 3). The 50 ms gate turns on for both fixtures (Q10, Q16).

- [x] Script Landing tests run against the Worker-backed sandbox through an in-process transport. *(`InProcessSandboxWorker` runs the Worker's own `sandboxRunner` behind the Worker interface, with cloned messages delivered a microtask later; every Vitest run and the Test Bench take it.)*
- [x] A Worker crash mid-chain stops the landing with an error and lands no later Script; the Turn Landing follows the rule the user set before this ticket started. *(`scriptLanding.workerFailure.test.ts`: a crash on run 2 of 3 lands none, shows one toast, and the next landing runs on a fresh Worker. `chainFailure.test.ts` covers the replay catch. Mutation-checked: the executor rethrow, the client's crash mapping and the toast condition.)*
- [x] `player` tells, toasts and `show` post one-way at every Timing, in today's order. *(`statCodeExecutor.prompts.test.ts`: tell, confirm, toast in order on the async engine with notices that never settle; `scriptSandbox.test.ts`: notices and prompts in call order. Mutating a tell into a round trip hangs the test.)*
- [x] During AI Output rewrites keep their order, and a retract still drops a stale round. *(`outputRun.test.ts` unchanged and green; `outputRun.workerFailure.test.ts`: a crash keeps each sentence, lands nothing, toasts once, and a retract runs Scripts again.)*
- [x] Both fixtures' E2E gates fail when any Script Chain slice or During AI Output run exceeds 50 ms, and pass. *(3 of 3 runs green on the final code: fixture 1's second turn longest slice 0.7–1.1 ms; fixture 2's 10.0–11.3 ms, gated for every chain of the second turn.)*
- [x] An ADR records the off-thread sandbox, both engines, the hook kinds, shipped data, request ids and the failure rule. *(`docs/adr/0024-the-sandbox-runs-off-the-main-thread.md`.)*
- [x] The Worker joins the Worker bundle test. *(`workerBundles.test.ts` lists `./sandboxWorker.ts`.)*

For you: on the large community world, narration streams without a stall from its During AI Output Script.

## Landed

- **Crash rulings (Q-A to Q-E):** a crashed Timing lands nothing, earlier Timings keep theirs, the story stays. One toast per crash (one `toastId`, so every landing one crash fails shares it). An output round keeps its sentences and lands nothing; an On Call Tool answers its empty result. The next run builds a fresh Worker. An answer to a prompt the crash left open posts nothing.
- **Each Turn ticks and item event runs** land one at a time (R29), so a crash keeps the ticks that already landed and lands no later one. The ADR says so.
- **Fixture 2's size floor (user ruling):** the per-run program floor moved to the Scripts' source size before any diet, `MIN_SOURCE_KB = 2450` (today 2540 KB, floored with ticket 04's margin), read through `__fmDev.scriptSourceKb()`. Cutting the fixture's filler turns it red (6.32 KB).
- **Fixture 2's evaluation targets (user rulings):** the diets lowered small runs and tickets 07–10 raised the first Before run, all before this ticket. Turn 2's first Before run read 222–260 ms at ticket 12, 224–269 ms at ticket 10 and 233–272 ms on this ticket's main thread, against 251–265 ms on the Worker. Targets are now Before 18–270 ms and After 7–74 ms, still ±25%, so the Before ceiling is 337.5 ms.
- **Fixture 2's prompt answers (user ruling):** the dev hook answers in a later task, as a player's click arrives. Answered in a microtask, the prompt's open, answer and resume formed one 30–45 ms task (once 107.7 ms); now turn 2's longest slice is 10–11 ms. `devScriptPrompts.test.ts` pins the later task.
- **Restated tests:** the executor and descriptor console tests read the main thread's "Console output:" line, since the Worker collects console output and logs none itself. The slice recorder takes evaluation net of prompt waits (`devScriptSlices.test.ts`).
- **Test seam:** `setSandboxWorker` routes runs to a test worker (named so the hooks rule does not read it as a React hook).
- **Coverage** (statement / branch): `sandboxRunner.ts` 98% / 83%, `scriptSandbox.ts` 94% / 81%, `chainFailure.ts` 100% / 88%, `createWorkerClient.ts` 96% / 85%, `outputRun.ts` 94% / 92%, `onCallRunner.ts` 88% / 50%.
- `createWorkerClient` gained `send` and `WorkerFailedError` rather than a hand-rolled channel.

**Not verified**

- Android, Electron and a real GPU.
- A prompt dialog open when the Worker crashes stays open; answering it does nothing.

**For you**

- On the large community world, narration streams without a stall from its During AI Output Script.
- Test Code in the editor shows a crash through ScriptBox's catch as the `SandboxFailed` message; a Before-AI tool call reports it to the model as "The Tool failed".
- `spec.md` and `issues/09-worker-spike.md` still cite `e2e/perf/worker-spike.spec.ts`, which ticket 10 removed.
