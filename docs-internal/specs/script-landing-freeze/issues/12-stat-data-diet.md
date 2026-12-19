# 12: Stat Data Diet

Status: ready-for-human
Blocked by: 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: stat data dropped from a run that reads it changes landed values silently; only a coverage test can see it.

**What to build:** A run carries only the stat data its code can reach, by the same name scan as the prelude diet (Q19). On the few-huge-Scripts fixture the stat data is 147 KB and 12.3 ms of every run, more than the whole prelude diet saves there. Any dynamic reach keeps the full stat data.

- [x] The scan picks the stats a run can reach: by name, through `self` and the owner stats, and through any helper that walks all stats; a run that walks all stats keeps them all. *Verified: `statReach` and `keepsOwnerStats` unit tests; walk, alias, spread, `in`, built-name and escape cases in `statCodeExecutor.preludeDiet.test.ts`.*
- [x] The prelude coverage test extends to stat data: every bundled world's Scripts and the coverage fixture land the same results with the stat diet as without it. A stat dropped from a run that reads it fails the test. *Verified: both coverage tests turn both diets off and on; a `dropStats` test drops Health, then Gold, and expects a case to differ.*
- [x] Writes to a stat the run did not read still land as today. *Verified: write-only, `owner.stats` write-only and global-stat Currency pay cases, plus `lands the writes of a stat the run never read`.*
- [x] From ticket 08: the Script scan also finds Scripts on entity-owned stats, so the engine preload and the diet see them. *Verified: `reads the Scripts on a stat the entity owns` in `sandboxPreload.test.ts`.*
- [x] The Landed section records per-run evaluation time on both fixtures before and after.

## Landed

Measured with `e2e/perf/prelude-diet.spec.ts` (headless, 3 rounds alternating stat diet off and on, prelude diet and engine by need on in both; one machine).

| Fixture | Before | After |
|---|---|---|
| Many runs: Before timing, per run | 4.3 ms | 1.9 ms |
| Many runs: After timing, per run | 4.1 ms | 1.9 ms |
| Many runs: program | 43 KB | 17 KB |
| Many runs: whole turn | 3276 ms | 3026 ms |
| Few huge Scripts: Before timing, per run | 85.7 ms | 68.5 ms |
| Few huge Scripts: After timing, per run | 40.6 ms | 20.9 ms |
| Few huge Scripts: During AI Output, per run | 58.8 ms | 45.7 ms |
| Few huge Scripts: program (Before timing) | 504 KB | 364 KB |
| Few huge Scripts: whole turn | 5281 ms | 4671 ms |

- 🔎 **The scan reads names in the raw code.** A stat stays when its code name appears anywhere, strings and comments included. `self` always stays.
- 🛑 **Keep-all triggers.** A `stats` word not followed by `.name`, `?.name` or `['literal']`; any backslash; ticket 08's dynamic reach or `this`. Review added one: a `stats` word the code-only pass blanked (in a string, a comment, or code it misread after a `/`) keeps all, since that pass can hide real code.
- 👥 **`owner.stats` keeps every entry unless the run drops the entities group** (spec-session ruling): every route to an entity entry walks that map. With entities dropped, only `self` stays.
- 📐 `E2E_DIET=prelude` still runs ticket 08's measurement; the default now measures the stat diet.
- Review: two agents (standards and spec). Coverage of `preludeDiet.ts`: 96.7% statements, 93.9% branches; only the DEV hook line is unrun. Mutations of each guard (walk scan, blanked-word count, backslash, owner-map rule, `self` keep, owner `self` keep, entity-stat Scripts) were each killed.

**Not verified**
- The host still marshals every stat each run and filters afterwards; host-side marshal time is not measured.

**For you**
- Play a turn in a world with many stats and Scripts and watch for a changed stat value or a Script error.
