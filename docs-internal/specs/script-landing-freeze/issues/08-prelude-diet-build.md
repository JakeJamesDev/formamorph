# 08: Prelude Diet Build

Status: ready-for-human
Blocked by: 07
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: a prelude dropped from a run that uses it breaks a world silently; only the coverage test can see it.

**What to build:** A run includes only the preludes its code can reach, by the static name scan ticket 07 picked. A Script runs on the Asyncify engine only when it calls `ask`, `confirm` or `input`; `tell`, toasts and `show` become one-way notices on the sync engine (Q18). Each run gets cheaper and turns end sooner (Stage 2).

- [x] The coverage test: every bundled world's Scripts, plus a fixture that touches each global, writes through each writer and reaches globals dynamically, give the same results with the diet as without it, under a pinned seed and placeholder pick. *Verified: `preludeDiet.bundled.test.ts` runs every Script, item, Effect and Tool of each bundled world twice (diet off, then on); `statCodeExecutor.preludeDiet.test.ts` holds the fixture's 63 cases.*
- [x] A prelude dropped from a run that uses it fails the coverage test. *Verified: a test drops each group in turn and expects a case that names it to differ; 21 mutations of the needs table and stubs were killed, 3 survived as redundant through the closure.*
- [x] Any dynamic reach falls back to the full program, if the scan route was picked. *Verified: fixture cases with split-string reaches; `this` counts only as code.*
- [x] Engine by need: a tell-only Script runs on the sync engine, and its tells, toasts and shows reach the player in today's order; a test asserts the order across a chain that mixes one-way notices and a prompt. *Verified: `statCodeExecutor.prompts.test.ts` and the three-Script chain in `statCodeTurn.prompts.test.ts`.*
- [x] The Landed section records per-run evaluation time on both fixtures before and after.

## Landed

Measured with `e2e/perf/prelude-diet.spec.ts` (headless, 3 rounds alternating diet off and on, one machine).

| Fixture | Before | After |
|---|---|---|
| Many runs: per run | 8.3 ms | 4.2 ms |
| Many runs: program | 103 KB | 43 KB |
| Many runs: whole turn | 3567 ms | 3239 ms |
| Few huge Scripts: Before timing, per run | 103.5 ms | 85.8 ms |
| Few huge Scripts: After timing, per run | 49.8 ms | 39.9 ms |
| Few huge Scripts: During AI Output, per run | 60.0 ms | 58.4 ms |
| Few huge Scripts: whole turn | 5466 ms | 5240 ms |

- 📏 **Stack lines stay the same.** A dropped group leaves a one-line stub padded to its line count. The editor's script box shows `eval.js:<line>`, so the coverage test compares the full error text.
- 🔗 **The closure follows lazy getters.** Listing `entities` reaches items, Effects and media getters, so a Script that names an entity keeps those groups. The spike's scan missed this, and its world stub crashed the world reader.
- 🧭 **Engine rule reads raw code.** A comment that names the player puts a Script on the async engine, which is the safe side.
- 🧹 The spike's probe is gone; its e2e spec now takes the numbers above. One DEV switch (`__fmDev.setScriptDiet`) turns off the diet or engine by need; ticket 12 uses it.
- Review: two agents (standards and spec). Coverage of `preludeDiet.ts`: 96% statements, 93% branches; only the DEV hook line is unrun.

**Not verified**
- The host still builds every group's source and drops the unused ones. The padding needs each dropped group's line count, so the host-side share of the gain is not taken and not measured.
- A computed key built at run time (`[]['constr' + 'uctor']`) passes the scan. It reaches nothing a `const` global hides, but no test proves that for every global.
- `codeOnly` can misread a regular expression that holds a quote after `)`. Then it blanks the rest of that line and can miss `this`.
- `scriptCodes` misses Scripts on entity-owned stats (older gap). Preload skips them.

**For you**
- Play a turn in a world with many Scripts and watch for a changed result or error.
