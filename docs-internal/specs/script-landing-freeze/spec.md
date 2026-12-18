# Spec: Script Landing Freeze

Status: ready-for-agent
Status note: 2026-12-18 · two adversarial review rounds (A1–A19, B1–B19), each mediated with measurements; the user adopted both mediations (round two: D1–D5 as Q5–Q9). Revised the same day for a second world shape, measured on a large community world (Q10–Q12). No tickets yet.

## Problem Statement

In a world with many **Scripts**, the game freezes twice every turn: once when the player sends an action, and again when the turn lands and the choices show. On Fantasy Futanari the freezes last 300–430 ms and 570–780 ms, and longer with DevTools open. The avatar stops moving during a freeze. When the game moves again, the avatar snaps: its hair and skirt fling out, because it takes the whole frozen time as one step.

The freezes are not new. A build from before the game-view-renders effort freezes the same way.

Measured cause (Fantasy Futanari 3.8.0, live cloud endpoint, instrumented runs on a loaded machine): 73 sandbox runs per turn, all on the sync engine, all in one task. The world has 5 stat Scripts in a blueprint group linked by 17 **Owners**, 2 **Before the AI** and 3 **After the AI**, plus one world Script and one After the AI tool: 21 runs on send, 52 at the landing.

| Part of the Script Chain | Total | Per run | Share |
|---|---|---|---|
| QuickJS evaluates the program | 574 ms | 7.9 ms | ~64% |
| **Sandbox Snapshot** build | 113 ms | 1.55 ms | ~13% |
| Program assembly | 42 ms | 0.57 ms | ~5% |
| Runtime and context setup | 21 ms | 0.29 ms | ~2% |
| Result read | 14 ms | 0.19 ms | ~1.5% |
| Landing the writes and planning | — | ~1.7 ms | ~14% |

- The program averages 103 KB. Of that, 74 KB is built-in code (the preludes) that is the same in every run. Parsing it is about 90% of an empty run, so re-parsing it 73 times is about 45% of the freeze.
- The runs follow one another with no break, so the browser draws no frame until the whole **Script Chain** finishes.
- The first Script landing of a session costs about 200 ms more: the sync engine loads lazily.
- Outside the chain, the send handler (115–178 ms) and the landing's last task, its React render and the Turn Landing (78–161 ms), also block. They are out of scope here.

A second world shape freezes for other reasons. It was measured on a large community world (Glowing Forest 0.9, one live run): 3480 ms at send, 1404 + 968 ms at the landing, and 175–547 ms stalls all through streaming.

- **A few huge Scripts.** 29 runs a turn, but the programs are 290–820 KB; the largest Script is 546 KB. One run alone takes 35–211 ms before the AI and 55–74 ms after it. Author code is most of each program, so the preludes are a smaller share than on Fantasy Futanari.
- **Prompts.** Most of its Scripts call `player`, so they run on the Asyncify engine, and a turn waits on the player's answers.
- **During AI Output per sentence.** A 225 KB During AI Output Script runs once per sentence while the narration streams: 16 runs of 59–77 ms each.
- **Not the sandbox.** About 85% of the send freeze is a quadratic text scan that checks whether After the AI Scripts name `turn` (fixed apart from this spec). At the landing and during streaming, trait-gate evaluation on every store write costs more than the Script Chain.

## Solution

The fix lands in three stages, each one useful on its own.

1. **Smooth.** The Script Chain gives the browser a frame between runs, QuickJS loads before the first turn, and the avatar's animation step has a ceiling. The Script Chain no longer freezes the page, and a stall that remains is a pause, not a snap. A gate fails if any uninterrupted stretch of a Script Chain exceeds 50 ms.
2. **Faster.** A run stops parsing built-in code it does not use. Each run gets cheaper, so turns end sooner.
3. **Off the main thread.** The sandbox moves into a Web Worker, so script work never competes with drawing at all.

Stage 1 fixes worlds with many small runs. A world whose single Scripts each run longer than a frame still stalls once per run until stage 3 (Q10).

What the player sees after stage 1, on a many-runs world: the Script Chain no longer freezes the page on send or when choices appear, and the avatar no longer snaps. Stalls of roughly 80–180 ms from the send handler and the landing's render remain. A script-heavy turn takes longer to finish, because frames now draw between runs (Q9); stage 2 wins that back.

## User Stories

1. As a player, I want the page to keep responding while my action's Scripts run, so that the game never feels hung.
2. As a player, I want the choices to appear without a long hitch, so that the end of a turn feels smooth.
3. As a player with an avatar showing, I want the avatar to keep animating through a turn's Scripts, so that the character feels alive.
4. As a player with an avatar showing, I want the avatar never to snap or fling its hair after a stall, so that a slow moment does not look broken.
5. As a player on a slow device, I want the avatar to move at normal speed, so that the step ceiling never puts it in slow motion.
6. As a player of a large authored world, I want turns to finish about as fast as in a small world, so that the world's depth does not cost me waiting.
7. As a player, I want my stats, traits and items to come out exactly as they do today, so that the speed-up changes nothing in my game.
8. As a player, I want an inventory, equip or stat action I take while a turn's Scripts run to apply right after they land, so that nothing I do mid-turn is lost or overwritten.
9. As a player, I want Stop to behave as today: it stops the turn's requests, and a landing already underway still finishes, so that my game never ends up half-landed.
10. As a player, I want leaving the game mid-turn to stop the Script Chain at its next break, so that nothing writes into a closed game.
11. As a player, I want the first turn of a session to be as smooth as later turns, so that the game's first impression is not a freeze.
12. As a player, I want a Script that asks me something to still ask me, so that `player` prompts work as before.
13. As a player, I want a Script that runs too long to stop at the same time limit as today, so that a bad script cannot hang my game.
14. As a player on Android and on the desktop build, I want the same fix, so that no build freezes.
15. As a world author, I want my Scripts to read and write the same globals as today, so that I change nothing in my world.
16. As a world author, I want the **Script Chain** order to stay exactly as it is, so that each Script still sees what the Scripts before it wrote.
17. As a world author, I want `console.log` output from my Scripts to appear as it does today, so that debugging still works.
18. As a world author, I want a Script error to report the same message and line as today, so that I can find my bug.
19. As a world author, I want a Script that uses only a few globals to run as correctly as one that uses them all, so that the faster path never drops something my Script needs.
20. As a world author, I want placeholder rolls to draw as they do today, so that my random values keep their spread.
21. As a developer, I want a test that fails when any stretch of a Script Chain blocks the main thread for more than 50 ms, so that the freeze cannot come back unseen.
22. As a developer, I want the chain's yield and clock under my control in tests, so that interleave tests are exact and fake-timer suites never hang.
23. As a developer, I want the avatar's step ceiling under a unit test, so that a removed clamp fails a test.
24. As a developer, I want a test that fails if a Script runs without a prelude its code uses, so that the prelude diet cannot break a world.
25. As a developer, I want a Worker failure to stop the landing with a clear error, not to land half a Script Chain, so that a broken Worker is never mistaken for a world with fewer scripts.
26. As a player of a world with a few very large Scripts, I want the page to keep drawing while each one runs, so that one big Script never freezes the game.
27. As a player, I want the narration to stream smoothly while a During AI Output Script rewrites each sentence, so that the story never stutters as it appears.
28. As a developer, I want the gate to cover a world with a few huge prompting Scripts as well as one with many small runs, so that a fix for one shape cannot hide a freeze in the other.

## Implementation Decisions

**Rulings**

- **Q1. The fix is staged: yield and clamp, then the prelude diet, then the Worker** (user, 2026-12-18, adopting the round-one mediation). The Worker stays the end state.
- **Q2. Dropped** (round two, Q7). It proposed handing a Sandbox Snapshot on after a run that wrote nothing. It is not exact: a placeholder not yet rolled draws once per snapshot built, so a handed-on snapshot would share one draw. It saved about 1.5 ms a turn.
- **Q3. A 50 ms gate on the Script Chain**, run locally and in `close-spec`, not in CI (CI only lists Playwright tests). Its measure is set by Q5.
- **Q4. Replaced by Q8.**
- **Q5. The gate measures the Script Chain's own slices** (user, 2026-12-18, D1). The yield helper records each uninterrupted stretch of the chain, in dev builds only. The gate fails when the longest slice on the fixture's second turn exceeds 50 ms. Long tasks overlapping the landing, the largest frame gap per landing, the chain's wall time and the turn's wall time are recorded, not gated. Long tasks were rejected as the measure: on main the chain's task starts before the landing mark, so a start-inside rule passes; after a yield, React tasks start inside the window and fail it for an out-of-scope cause.
- **Q6. An outside action waits for the Script Chain** (user, 2026-12-18, D2). An inventory, equip or stat action the player takes while a chain is between runs is queued and applies right after the Script Landing ends, as it does today when the click waits behind the frozen task. This keeps the chain on one base: today a script's write overwrites a mid-chain edit to the same stat, and the inventory settle re-reads the live store at each write.
- **Q7. Q2 is dropped** (user, 2026-12-18, D3).
- **Q8. HOST_READ in the Worker ships its data up front** (user, 2026-12-18, D4). A sync VM in a Worker cannot wait on the main thread without SharedArrayBuffer, and most HOST_READ slots build data, not text. So each run carries the data of every prelude it includes, chosen by stage 2's scan, and stays on the sync engine. The stage 3 spike measures that cost per run and returns to the user if it eats the gain. The Q37/Q48 host-call tests are restated for the Worker form.
- **Q9. Stage 1 may make script-heavy turns longer** (user, 2026-12-18, D5). Measured headless with software rendering: +95–270 ms on send, +320–910 ms at the landing, because frames render between slices. A human check on a real GPU follows stage 1, and stage 2 cuts each run.

**Stage 1: yield, preload, clamp, gate**

- **Yield primitive.** `scheduler.yield()` where present, a MessageChannel post otherwise, never `setTimeout` (measured +40–217 ms over MessageChannel). The ticket feature-detects; browser support for `scheduler.yield` is unchecked.
- **Budget.** The chain yields once a slice has run for the budget. At 8 ms it yielded after nearly every run (70 of 73), with a longest slice of 26 ms; at 32 ms the longest slice was 47 ms. The ticket picks the budget from wall-time measurements and keeps the longest slice under about 33 ms.
- **The chain stays sequential.** Each run still awaits the one before, and nested switch and item runs stay inside their parent run.
- **Seam.** The yield and its clock are injectable through a port, so tests force a yield after run N and fake-timer suites never wait on it. A MessageChannel port is closed when unused, so it never holds a test process open. A slice ends before any await that leaves the task: the QuickJS load and a `player` prompt.
- **Stop checks at each yield.** The three inputs that stop a landing today (unmounted, the play signal, the re-roll signal) are checked at each yield, so a chain stops at its next break. A Stop never cancels the live After the AI landing, by design (ADR-0023); that stays.
- **Outside actions wait (Q6).** Panel actions that write the playthrough queue while a Script Landing runs and apply when it ends, in click order.
- **Preload.** The sync QuickJS engine loads when a game whose world has Scripts mounts, so the first turn pays no load.
- **Avatar step ceiling.** The avatar viewer passes at most about 0.1 s to the animation mixer and to the avatar update per frame, through a pure step function. During a chain the page measured 20–30 fps, so a 1/30 s ceiling would slow the avatar. Time beyond the ceiling is dropped, as the viewer already drops time while hidden. If one 0.1 s spring-bone step still flings (unchecked), the ticket sub-steps it. A clip handoff timed by the wall clock can start slightly early in clip time after a clamped stall; that is accepted.
- **Landing marks.** Dev-only performance marks (behind `import.meta.env.DEV`) bracket each Before the AI and After the AI Script Landing, for the recorded numbers.
- **Known limits, stated.** One Script can still block for up to its 1000 ms time limit until stage 3. The Test Bench's script check walks Scripts in its own loop, which the yield does not reach.

**Stage 2: prelude diet**

- **The route.** A run includes only the preludes its code can reach. Precompiling was ruled out: in quickjs-emscripten 0.30.0 a compile-only result cannot be called or encoded, and no version through 0.32.0 can run compiled code.
- **The spike first** measures each prelude's size and the set every run needs anyway: the wrapper calls each writer helper on every run, and preludes share helpers. It then picks between:
  - **A static name scan**, with stubs for the writers a run does not include. Any dynamic reach (`eval`, `Function`, `constructor`, `globalThis`, `this`) falls back to the full program.
  - **Lazy preludes**, each evaluated inside the VM on first read.
- The spike states the expected gain per run before the build ticket starts.

**Stage 3: Worker**

- **A spike first:** QuickJS loads and runs in a module Worker in the web build, the Electron build and the Android APK. It checks that a Worker's console output reaches the logs on each, and it measures the cost of the data each run ships (Q8).
- **What moves.** Only the sandbox run itself moves. Snapshot building, program assembly and result reading stay on the main thread; together they measured about 4 ms per run, which the stage 1 yield already spreads across frames.
- **The sandbox contract changes.** Today a caller passes a result reader and host functions that take QuickJS handles; handles cannot cross the Worker boundary. The Worker reads the result into a plain encoding that keeps today's distinctions (for example `undefined` against `NaN`), and the suites that mock the sandbox change with it.
- **Host hooks fall into four kinds:**
  - **Shipped state:** placeholder rolls (values and weights per entry, rolled in the Worker) and money (the ledger, the stat-write readers and the currency and inventory rules run in the Worker; the settled ledger returns with the result).
  - **Shipped data:** HOST_READ, per Q8.
  - **Round trips:** `player` prompts, on the async engine as today. The Worker channel needs a main-to-Worker reply mid-request, and no client timeout may kill a run held open by a prompt.
  - **Notify:** `player.show` during **During AI Output** is one-way and never waits; posting it before the result keeps today's order.
- **Failure.** A Worker that fails to start or crashes mid-run yields a failure kind that the per-script catch does not swallow. The landing stops and reports an error; it never lands the rest of a chain. What the Turn Landing does next (whether the turn and the AI's choices are kept) is ruled before the Worker ticket starts; today a failed run returns nothing and the Turn Landing carries on.
- **Console.** The Worker does not forward `console.log` itself; the main thread logs the returned output, as it already does.
- **During AI Output** needs no ordering work: sentence rewrites already queue per sentence.
- The Worker file follows the `src/lib/<name>Worker.ts` convention and joins the Worker bundle test.

**Two world shapes (Q10–Q12)**

- **Q10. The 50 ms gate covers both shapes, at different stages** (user, 2026-12-18, adopting the community-world proposal). A yield between runs cannot split one run. So on a world of a few huge Scripts, stage 1 records each run's length but does not gate it; stage 3 gates every Script Chain and every During AI Output run on both fixtures.
- **Q11. During AI Output runs are in scope** (user, 2026-12-18). Each sentence's run blocks the stream. Stage 1 records them with the same slice measure; stage 3 moves them to the Worker with the rest. Their order already holds through the per-sentence queue.
- **Q12. Prelude-diet gains are stated per shape** (user, 2026-12-18). The stage 2 spike reports the gain on both fixtures. On the few-huge-Scripts shape, author code is most of each program, so the gain is expected to be small there.
- **Outside the sandbox.** The quadratic `turn` scan on send is fixed apart from this spec. Trait-gate evaluation on every store write is a separate effort (see Out of Scope).

**Glossary and ADR**

- With stage 1: the **Script Landing** entry's line that the Test Bench "runs it with nothing landed" is corrected; the Test Bench's check uses the chain's snapshot and its own walk, not the landing. The **Sandbox Snapshot** entry stays "taken once per Script" (Q2 dropped).
- Stage 3 adds an ADR: the sandbox runs off the main thread, the four hook kinds, shipped data, and the failure rule.

## Testing Decisions

A good test drives the public seam and asserts what a player or author would see: the landed stats, traits and writes, the error message, the slice length. It never asserts which thread ran a step or how a message was shaped.

- **E2E slice gate (Q3, Q5; stage 1).** Playwright plays two turns on a generated dev fixture shaped like Fantasy Futanari: 17 **Owners** linked to a blueprint group of 5 Scripts (2 Before the AI, 3 After the AI), plus a world Script, for 21 runs on send and 52 at the landing. The fixture prints its run counts, its average program size (about 100 KB) and its average evaluation time per run (about 8 ms), which must match Fantasy Futanari's. The gate reads the dev-only slice record on the second turn and fails when the longest slice exceeds 50 ms. It records the overlapping long tasks, the largest frame gap, and the chain and turn wall times. The ticket records its red-on-main number (the whole chain, about 230–650 ms) before the yield goes in. The fixture is generated, never a copy of a private world. Prior art: the `layeredPerf` dev fixture and the throwaway handoff probe.
- **Second fixture (Q10; stage 1 records, stage 3 gates).** A generated world of a few large Scripts: a handful of 300–800 KB programs, mostly author code, most of them calling `player`, plus a During AI Output Script that runs per sentence. The fixture prints its runs per Timing, program sizes and per-run evaluation times. The probe answers each `player` prompt with a fixed reply, and time spent waiting on the player is never counted in a slice. Stage 1 records the longest run and every During AI Output run on it; stage 3 turns the 50 ms gate on for both fixtures.
- **Interleave tests (stage 1).** Through the yield seam, a test forces a yield after run N and then: a panel stat write, an inventory write and an equip each wait and apply after the landing (Q6); a save waits or captures the pre-chain state; an unmount stops the chain at that yield and nothing writes afterwards; a Stop during the live After landing does not cancel it. Prior art: the Script Landing tests with a recording port (ADR-0020), the unmount-cancel rule.
- **Fake-timer audit (stage 1).** The suites that use fake timers and reach a Script Chain run green with the yield in.
- **Avatar step unit test (stage 1).** A frame after a long stall passes the ceiling, not the stall, to the mixer and the avatar. Removing the clamp fails it.
- **Prelude coverage test (stage 2).** Every bundled world's Scripts, plus a fixture that touches each global, writes through each writer and reaches globals dynamically, give the same results with the diet as without it, under a pinned random seed and placeholder pick. A prelude dropped from a run that uses it fails the test.
- **Script Landing tests (stage 3)** run against the Worker-backed sandbox through an in-process transport in Vitest, where no real Worker exists. The suites that mock the sandbox change with its contract.
- **Worker failure test (stage 3).** The Worker crashes mid-chain; the landing reports an error and lands no later Script.

## Out of Scope

- The main-thread work outside the Script Chain: the send handler, owner-pin and trait-gate reads in the turn runner, and React renders at the landing.
- Trait-gate evaluation on every store write. On the few-huge-Scripts world it costs more than the Script Chain at the landing and during streaming; it needs its own effort.
- The quadratic `turn` scan on send, fixed on its own.
- The Test Bench's script check, which still blocks the editor on a world this size.
- Reusing one QuickJS runtime across runs. A shared runtime measured no gain, and each run keeps a fresh runtime.
- Precompiled prelude code (not possible in quickjs-emscripten through 0.32.0).
- Patching or handing on a Sandbox Snapshot (Q2 dropped).
- A SharedArrayBuffer channel for synchronous hooks. It needs cross-origin isolation, which can break embedded images.
- Changing either measured world.

## Further Notes

- Evidence and raw numbers: `choices-handoff-hang.md` in the game-view-renders side-session notes, with both review rounds summarized. The throwaway probe `e2e/perf/choices-handoff.spec.ts` (untracked; its newest copy, with the Long Animation Frame observer, `HANG_YIELD` and the marks output, is in the `_hang-base` worktree) reproduces the freeze on any world through `HANG_WORLD`; `HANG_AFTER=6000` waits long enough to catch the landing.
- The user's video showed freezes of 0.6–0.9 s in a dev build with DevTools open; the probe measured 300–780 ms on the same world in headless Chromium.
- Prototype yield, measured headless (MessageChannel, 8 ms budget): longest slice 26 ms (median 11), landing chain wall time 549–645 ms → 1246 ms, largest frame gap in a landing 367–883 ms → 117 ms.
- The community world's run (Glowing Forest 0.9, a 30 MB download, kept outside the repo): probe outputs `.scratch/gf-3.*` in `_hang-base`. The probe takes Cancel on each `player` prompt there.
- Proposed ticket order: 01 avatar ceiling (S) · 02 both fixtures, marks, slice measure (M) · 03 yield, seam, stop checks, preload, Q6 queue, gate on (L) · 04 human check on a real GPU (S) · 05 prelude diet spike (S–M) · 06 prelude diet build and coverage test (L) · 07 Worker spike (M) · 08 sandbox contract change (L) · 09 Worker, hook kinds, failure rule, ADR (L).
