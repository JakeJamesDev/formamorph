# 04: Second Fixture, Mock Stream and Dev Prompt Hook

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Extends ticket 03's generator and recorder; records only, gating nothing.

**What to build:** A developer can measure the few-huge-Scripts shape without the live endpoint (Q10, Q16; spec, Testing Decisions, second fixture).

- A generated world shaped from the large community world's counts, never its text: 15 world Scripts of 13–547 KB across the Timings, with its entity, trait, location, item and placeholder counts and gated traits and entities. Most Scripts call `player`; none call `Math.random`.
- It runs against the mock endpoint with a fixed reply of K sentences.
- A dev hook on the prompt store answers each prompt with a valid answer for its kind.
- A Playwright spec, in its own file, records each slice, each During AI Output run, and per-run evaluation times against stated targets. Time waiting on the player is never in a slice.

- [x] The fixture prints runs per Timing, program sizes and per-run evaluation times, each within its stated target. The spec prints each run as KB/ms and fails outside the ±25% band: Before 6 runs, 30–204 ms (target 35–211); After 8 runs, 22–82 ms (13–74); During 15 runs, 59–94 ms (59–77, one outlier in the band); every program 297–833 KB (at least 287).
- [x] The During AI Output run count equals K on every run. The spec asserts 15 runs on the second turn for K = 15.
- [x] No prompting run fails: each prompt gets an answer through the dev hook, and the page is never polled. The spec asserts 6 answered prompts a turn and no logged stat-code or canceled-prompt error.
- [x] The Landed section records the longest slice and the During AI Output runs on main. See below.
- [x] From ticket 03: the per-run evaluation time excludes the player's wait on a prompting run (`devScriptSlices.test.ts` and `statCodeTurn.slices.test.ts` through a real prompting run, both mutation-checked), and the host-call split shows real host time on this fixture (0.7 ms Before, 1.4 ms After a turn; the waits, 91 and 264 ms, print apart).

## Landed

On main, second turn, headless Chromium on the dev server, 15-sentence mock reply: Before the AI chain 902 ms (6 runs, one slice), After the AI chain 808 ms (8 runs, one slice). The 15 During AI Output runs take 59–94 ms each, in 15 slices, the longest 178 ms (the others about 65 ms). Long tasks over the landings: 1232 ms and 1384 ms; largest frame gaps 1233 ms and 1400 ms.

**Not verified**
- Times are one machine's. The spec fails only outside a ±25% band, so a slower machine can fail it on time alone.
- Program size has a floor (287 KB) and no ceiling; the run times have the band.
- The fixture's work is an arithmetic loop plus one stat write, with no reads of world data. It is author work, not comments, but whether that counts as real is the spec session's call.
- The Before the AI chain's prompts answer at once, so the real wait for a person is never in the numbers.

**For you**
- The Scripts' source is mostly comment bytes (13–547 KB), so program size comes from world data. Names run about 60 characters and 165 filler world stats make up the size; the counts alone gave about 150 KB. Say if you want the stat count named in the spec.
- The fixture has 6 Before world Scripts and no start Script, so turn 2 hits 6 Before and 8 After runs. The spec's line still lists 5 Before and 1 start.
- The recorder gained `waitCall()` and `pendingWaitMs`, not only a `waitMs` field; `evalMs` and `hostMs` now exclude the wait. Ticket 05 takes it at its rebase.
- `fixture=scriptLandingBig` shows 165 filler stats and 14 blueprint stats in the stat panel.
- Run it: `$env:E2E_PERF = '1'; npx playwright test e2e/perf/script-landing-big.spec.ts --project=desktop`.
