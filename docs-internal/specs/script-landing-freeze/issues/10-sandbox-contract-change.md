# 10: Sandbox Contract Change

Status: ready-for-human
Blocked by: 08, 09, 12
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: every Script result crosses the new encoding; a lost distinction changes landed values.

**What to build:** The sandbox returns plain results instead of QuickJS handles, so it can move off the main thread. It still runs on the main thread in this ticket (Stage 3, "The sandbox contract changes").

- [x] The result encoding keeps today's distinctions (for example `undefined` against `NaN`); a test covers each. *(`scriptSandbox.test.ts`: every primitive on both engines, `-0`, bigint, symbol, list items, a thrown dump, a structured clone; mutations of the NaN and undefined encodings fail it.)*
- [x] Host hooks take the four kinds: shipped state, shipped data, round trips and notify. *(`SandboxHooks` in `scriptSandbox.ts`; `scriptSandbox.test.ts` covers each kind; `statCodeExecutor.shipped.test.ts` proves a real run's state and data survive `structuredClone`.)*
- [x] The suites that mock the sandbox use the new contract, and the host-call tests are restated for it. *(`src/test/hostCalls.ts` counts `hookCalls`; the Q37/Q48 restatements are listed below.)*
- [x] Every bundled world lands the same stats, traits and writes as before. *(A one-off probe ran the 8 bundled worlds' Scripts at `0a48045e1` and on this branch under a pinned random source: 24 runs, 0 diffs. The parity pins hold unchanged.)*
- [x] From ticket 12: the host builds only the stats a run keeps, instead of marshaling every stat and filtering afterwards. *(`statCodeExecutor.preludeDiet.test.ts`, "builds only the stats the run keeps": a mutation of either filter fails it.)*

## Landed

- **Criterion from ticket 12:** the host builds only the stats a run keeps, in `stats` and `owner.stats`. `statCodeExecutor.preludeDiet.test.ts` ("builds only the stats the run keeps") fails when either filter is removed. Money's host-side stat moves keep their own ledger (Q-C); the "pays a Currency backed by a global stat it never names" case passes through the new contract.
- **Shipping cost (Q-A):** every slot a kept prelude group registers is built before the run. Ticket 09 measured 2.7 ms (sync) and 3.3 ms (Asyncify) a run at the large world's size; that cost stands until ticket 11 moves evaluation off the main thread. A group the diet drops registers no slots, so it ships nothing (`statCodeExecutor.preludeCost.test.ts` caught this during the build).
- **Restated host-call tests (Q8, Q37/Q48):**
  - `statCodeExecutor.heavyText.test.ts`: each dictionary value resolves once when the run ships, however often code reads it, also when code reads none.
  - `sandboxSnapshot.locationLinks.test.ts`: a run that never reaches a location builds no links; a run that ships them builds each location's links once, read or not.
  - `statCodeExecutor.test.ts`: "calls the host roll" became "draws roll() from the entry it hangs off". `roll()` now always takes the weighted draw sandbox-side; `StatCodePlaceholderSet.pick` still steers value resolution, not `roll()`.
- **`SandboxResult.hookCalls`** lists each hook call by name, in dev builds only. It is the one place the host-call tests can see sandbox-side reads.
- **Q-B:** the in-app capture (`devWorkerSpike.ts`, `devWorkerSpikeReplay.ts`) and `e2e/perf/worker-spike.spec.ts` are removed. `scripts/workerSpike/` imports neither; `node scripts/workerSpike/build.mjs` builds and `worker-spike-page.spec.ts` passes on web.
- **Left to ticket 11:** on the Asyncify engine `player.tell` and `toast` still go through the prompt round trip, as today.
- Coverage on the new modules (statement / branch): `sandboxRules.ts` 95% / 76%, `scriptSandbox.ts` 96% / 91%, `statWriteReaders.ts` 91% / 84%.

**Not verified**

- The check page in Electron and on Android (ticket 09's Android step stays the user's).

**For you**

- `spec.md` (spike results) and `issues/09-worker-spike.md` still cite `e2e/perf/worker-spike.spec.ts`, which Q-B removed.
