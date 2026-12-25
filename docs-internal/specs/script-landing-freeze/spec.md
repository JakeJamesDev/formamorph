# Spec: Script Landing Freeze

Status: done
Status note: 2026-12-19 · tickets 01–13 · last landing f4ca552cd5 · Review: spec text corrected; one gap became ticket 13. Closed red: statCodeExecutor.preludeCost.test.ts (load timing, 1.58x against 1.5x under the full suite; 1.41x alone).
Spec session: script-landing-freeze — spec
Planning note: 2026-12-18 · three adversarial review rounds (A1–A19, B1–B19, C1–C11), each mediated with measurements; the user adopted all three mediations (round two: Q5–Q9; round three: Q13–Q17). Q10–Q12 cover a second world shape, measured on a large community world. 11 tickets published 2026-12-18; ticket 13 opened by the close review.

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

- **A few huge Scripts.** The Script Chain is 14 runs (6 Before the AI, 8 After the AI); the largest Script is 547 KB, and every program is at least 287 KB (about 74 KB of preludes and about 200 KB of snapshot data). One run alone takes 35–211 ms before the AI and 13–74 ms after it, plus one After run that waits on a prompt. By time, author code is most of each large run.
- **Prompts.** 11 of the 14 chain runs name `player`, so they run on the Asyncify engine (about 2× the evaluation time of the sync engine in Node), and a turn waits on the player's answers. 5 of the 11 Scripts only call `tell`.
- **During AI Output per sentence.** A 225 KB During AI Output Script runs once per sentence while the narration streams: 15 runs of 59–77 ms each.
- **Trait gates, not the sandbox.** Gate evaluation took 7.1 s of main-thread time in one turn: `inPlay()` is not memoized, so every read and every hook evaluates the gates again (1060 evaluations a turn, about 8 ms each). That covers the chain's own reads (1.35 s), followers of store writes (3.7 s, mostly during streaming) and React renders (1.7 s). The sandbox is about a fifth of the landing.
- **The send freeze** was about 85% a quadratic text scan of After the AI Scripts, now fixed apart from this spec.

## Solution

The fix lands as a gate memo and three stages, each one useful on its own.

0. **Gate memo.** Trait gates are evaluated once per distinct input and shared by every reader. On the large community world this cut gate time from 7.1 s to about 0.1 s a turn (Q13).
1. **Smooth.** The Script Chain gives the browser a frame between runs, QuickJS loads before the first turn, and the avatar's animation step has a ceiling. The Script Chain no longer freezes the page, and a stall that remains is a pause, not a snap. A gate fails if any uninterrupted stretch of a Script Chain exceeds 50 ms.
2. **Faster.** A run stops parsing built-in code it does not use. Each run gets cheaper, so turns end sooner.
3. **Off the main thread.** The sandbox moves into a Web Worker, so script work never competes with drawing at all.

Stage 1 fixes worlds with many small runs. On a world of a few huge Scripts, each slice holds one run's preparation, the run and its landing: 100–400 ms before the memo, and still one run long after it. Those worlds need stage 3 (Q10).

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
26. As a player of a world with a few very large Scripts, I want each Script's own run never to block the page, so that one big Script never freezes the game.
27. As a player, I want a During AI Output Script to add no stall over 50 ms per sentence, so that rewriting the narration never makes it stutter.
28. As a developer, I want the gate to cover a world with a few huge prompting Scripts as well as one with many small runs, so that a fix for one shape cannot hide a freeze in the other.
29. As a player of a world with many trait gates, I want the game to work out who and what is present once per change, not once per reader, so that gates never cost seconds a turn.

## Implementation Decisions

**Rulings**

- **Q1. The fix is staged: yield and clamp, then the prelude diet, then the Worker** (user, 2026-12-18, adopting the round-one mediation). The Worker stays the end state. Q13 adds the gate memo before stage 1.
- **Q2. Dropped** (round two, Q7). It proposed handing a Sandbox Snapshot on after a run that wrote nothing. It is not exact: a placeholder not yet rolled draws once per snapshot built, so a handed-on snapshot would share one draw. It saved about 1.5 ms a turn.
- **Q3. A 50 ms gate on the Script Chain**, run locally and in `close-spec`, not in CI (CI only lists Playwright tests). Its measure is set by Q5.
- **Q4. Replaced by Q8.**
- **Q5. The gate measures the Script Chain's own slices** (user, 2026-12-18, D1). The slice recorder records each uninterrupted stretch of the chain, in dev builds only. The gate fails when the longest slice on the fixture's second turn exceeds 50 ms. Long tasks overlapping the landing, the largest frame gap per landing, the chain's wall time and the turn's wall time are recorded, not gated. Long tasks were rejected as the measure: on main the chain's task starts before the landing mark, so a start-inside rule passes; after a yield, React tasks start inside the window and fail it for an out-of-scope cause.
- **Q6. An outside action waits for the Script Chain** (user, 2026-12-18, D2). An inventory, equip or stat action the player takes while a chain is between runs is queued and applies right after the Script Landing ends, as it does today when the click waits behind the frozen task. This keeps the chain on one base: today a script's write overwrites a mid-chain edit to the same stat, and the inventory settle re-reads the live store at each write.
- **Q7. Q2 is dropped** (user, 2026-12-18, D3).
- **Q8. HOST_READ in the Worker ships its data up front, on both engines** (user, 2026-12-18, D4; extended by Q14). A sync VM in a Worker cannot wait on the main thread without SharedArrayBuffer, and most HOST_READ slots build data, not text. So each run carries the data of every prelude it includes, chosen by stage 2's scan. HOST_READ never decides the engine; a run takes the Asyncify engine only when it waits on the player. The stage 3 spike measures the shipping cost per run at the large world's size and returns to the user if it eats the gain. The Q37/Q48 host-call tests are restated for the Worker form.
- **Q9. Stage 1 may make script-heavy turns longer** (user, 2026-12-18, D5). Measured headless with software rendering on Fantasy Futanari: +95–270 ms on send, +320–910 ms at the landing, because frames render between slices. A human check on a real GPU follows stage 1, on both shapes, and stage 2 cuts each run.
- **Q14. One HOST_READ form for both engines** (user, 2026-12-18, round-three D2). Shipped data, on sync and Asyncify runs alike. Lazy round trips on Asyncify runs are the fallback only if the stage 3 spike shows shipping eats the gain.
- **Q17. Engine by need is a stage 2 spike question** (user, 2026-12-18, round-three D5). 5 of the large world's 11 `player` Scripts only call `tell`, yet take the Asyncify engine; the gain (about 2× on evaluation) is measured in Node only, not in the app.
- **Q18. Engine by need is built with the prelude diet** (user, 2026-12-18, after ticket 07). The spike measured about 150 ms a turn on the second fixture from the 5 tell-only Scripts. Ticket 08 builds it under the coverage test.
- **Q19. The stat data gets its own diet** (user, 2026-12-18, after ticket 07). On the second fixture, 147 KB of stat data costs 12.3 ms of every run, more than the prelude diet saves there. Ticket 12 ships only the stats a run can reach, by the same scan, after ticket 08 and before the sandbox contract change.
- **Stat diet scope** (ticket 12 intent, 2026-12-18). The name scan diets the global `stats` map; entity stat maps stay lazy. Code can reach the owner stat map through any entity entry without the word `stats`, so a run keeps all owner stats, or only `self` when it drops the entity prelude group. A stat stays when its code name appears anywhere in the raw code, as a substring. Any whole-map reach (a walk, aliasing, a computed key, an escape) keeps every stat. Write-only stats, host-side stat writes and owner-stat writes land as today, each with a coverage case.

**Gate memo (Q13)**

- **Q13. The gate memo is part of this spec, before stage 1** (user, 2026-12-18, round-three D1). It reopens the "separate effort" line on new evidence: a prototype cut gate time on the large world from 7122 ms to 115 ms a turn, the gaps after its first Before runs from 529/148 ms to 87/39 ms, and the sum of its landing frame gaps from 5535 to 2850 ms.
- **What it memoizes.** One evaluation per distinct gate input, shared by the play reads and the hooks that resolve the in-play world. The key is the identities of the state slices the evaluation reads, never a whole-state version: a land step's state is a view with one identity whose slices change, and most callers build a new read object per read.
- **Where it lives.** One bounded cache per mounted game, never a module-level store (ADR-0023). The ticket decides where it hangs.
- **What it leaves.** Followers that recompute on stream writes, and about 20 readers that re-render on each write, stay out of scope.

**Stage 1: yield, preload, clamp, gate**

- **Where it lives.** The yield seam, the slice recorder and the stop checks live in the Script Chain's loop, so they cover the Before and After the AI landings and the During AI Output runs, which reach the chain without the landing. The stop inputs come from the Script Landing for landed runs and from the output run's round for During AI Output runs.
- **Yield primitive.** `scheduler.yield()` where present, a MessageChannel post otherwise, never `setTimeout` (measured +40–217 ms over MessageChannel). The ticket feature-detects; browser support for `scheduler.yield` is unchecked.
- **Budget.** The chain yields once a slice has run for the budget. At 8 ms it yielded after nearly every run (70 of 73), with a longest slice of 26 ms; at 32 ms the longest slice was 47 ms. The ticket picks the budget from wall-time measurements and keeps the longest slice under about 33 ms.
- **The chain stays sequential.** Each run still awaits the one before, and nested switch and item runs stay inside their parent run.
- **Seam.** The yield and its clock are injectable through a port, so tests force a yield after run N and fake-timer suites never wait on it. A MessageChannel port is closed when unused, so it never holds a test process open. A slice ends before any await that leaves the task: the QuickJS load and a `player` prompt.
- **Host time apart.** The recorder reports the time spent inside host calls apart from run time, so a slow host call is never blamed on the sandbox.
- **Each yield lets React render.** A yield lets React render the store writes the chain made so far. On the large world that render measured about 270 ms inside one slice before the memo. The ticket records it on the second fixture; the render itself is out of scope.
- **Stop checks at each yield.** The three inputs that stop a landing today (unmounted, the play signal, the re-roll signal) are checked at each yield, so a chain stops at its next break. A Stop never cancels the live After the AI landing, by design (ADR-0023); that stays.
- **Outside actions wait (Q6).** Panel actions that write the playthrough queue while a Script Landing runs and apply when it ends, in click order. The queue is per game: inventory actions, stat edits, trait toggles and clock writes. In a live turn the Action List Runner already refuses these writes, and that stays. The queue covers the Script Landings the runner does not track (detached switch and item runs): while one holds, runner actions queue and report "queued" instead of refusing. A queued action is never dropped: a send, and a move into the past, wait for the queue to apply first. Saves wait too and capture the landed state. The hold spans a `player` prompt's wait. During AI Output runs take no hold; an On Call run's own landing does. A stopped chain lands nothing and logs no error.
- **Preload.** The sync QuickJS engine loads when a game whose world has Scripts mounts. The Asyncify engine loads too when any Script names `player`. The first turn pays no load.
- **Avatar step ceiling.** The avatar viewer passes at most about 0.1 s to the animation mixer and to the avatar update per frame, through a pure step function. During a chain the page measured 20–30 fps, so a 1/30 s ceiling would slow the avatar. Time beyond the ceiling is dropped, as the viewer already drops time while hidden. If one 0.1 s spring-bone step still flings (unchecked), the ticket sub-steps it. A clip handoff timed by the wall clock can start slightly early in clip time after a clamped stall; that is accepted.
- **Landing marks.** Dev-only performance marks (behind `import.meta.env.DEV`) bracket each Before the AI and After the AI Script Landing, for the recorded numbers.
- **Known limits, stated.** One Script can still block for up to its 1000 ms time limit until stage 3. The Test Bench's script check walks Scripts in its own loop, which the yield does not reach.

**Stage 2: prelude diet**

- **The route.** A run includes only the preludes its code can reach. Precompiling was ruled out: in quickjs-emscripten 0.30.0 a compile-only result cannot be called or encoded, and no version through 0.32.0 can run compiled code.
- **The spike first** measures each prelude's size and the set every run needs anyway: the wrapper calls each writer helper on every run, and preludes share helpers. It then picks between:
  - **A static name scan**, with stubs for the writers a run does not include. Any dynamic reach (`eval`, `Function`, `constructor`, `globalThis`, `this`) falls back to the full program.
  - **Lazy preludes**, each evaluated inside the VM on first read.
- The spike states the expected gain per run, by time, on both fixtures before the build ticket starts (Q12).
- **Engine by need (Q17).** The spike also measures running a Script on the Asyncify engine only when it calls `ask`, `confirm` or `input`. `tell`, toasts and `show` then become one-way notices on the sync engine.
- **Spike results (ticket 07, 2026-12-18; headless Chromium, dev server, one machine; `e2e/perf/prelude-diet.spec.ts`).**
  - **Sizes.** Per run, on the many-runs world (103 KB program): `stats` 32.7 KB / 2.8 ms, `entities` 13.2 KB / 0.8 ms, `media` 8.5, `world` 7.9, `placeholders` 7.1, `items` 6.6, `locations` 5.1, `effects` 5.0, `currencies` 3.4, `entryMap` 3.8, `traits` 2.5, `dictionaries` 2.4, `clock` 2.0, `builtins` 1.3 KB; each of those is 0.1–0.8 ms. Everything but `stats` adds up to about 70 KB, near the 74 KB of preludes measured on Fantasy Futanari; the rest is stat data.
  - **Needed anyway.** `head`, `builtins`, `hostRead`, `entryMap`, `stats` (with `self` and the owner stats), `clock`, `turn`, `options`, the choices reader, `args` and `notes`: about 3.2 ms of the 7.2 ms prelude time on the many-runs world. The `world` prelude stays only as a stub, because `clock.advance` calls into it. A prelude stays with the preludes it calls while it builds: `entities`, `items` and `locations` keep `placeholders`, `world` and `media`.
  - **Writers.** The wrapper reads each writer helper (`PLACEHOLDER_WRITES`, `TRAIT_WRITES`, `ENTITY_WRITES`, `DICTIONARY_WRITES`, `ENTITY_STAT_WRITES`, `WORLD_WRITES`) on every run, so a run that drops their prelude needs a stub for each. The stubs are one-line functions; the spike did not build or time them, and no diet program ran. Ticket 08 builds them under the coverage test.
  - **Route: the static name scan.** The routes came within about 10% of each other on time: per run, prelude evaluation only, scan 3.2 ms and lazy 3.5 ms against 7.2 ms in full on the many-runs world (lazy 10% slower), and 19.3 ms against 19.0 ms against 22.9 ms on the few-huge-Scripts world (lazy 2% faster). By the ruling on a tie, the scan wins; it also keeps every global a plain `const`, and its program is smaller (41 KB against 103 KB on the many-runs world), which cuts the Worker's shipping cost. Lazy keeps every prelude's text in the program and turns each global into an accessor. The probe found no Script that reaches dynamically on either fixture; no bundled world was scanned for that.
  - **Expected gain per run** (same run, same machine). Many-runs world: 4.0 ms of a 7.2 ms prelude evaluation, about 47% of an 8.4 ms run, so about 290 ms of the 600 ms evaluation in a turn's 73 runs. Few-huge-Scripts world: 3.6 ms a run, because its Scripts read entities, items, stats and placeholders and those stay. That is 3% of the average 105 ms Before run, 7% of the average 50 ms After run (4–16% across its 22–82 ms range) and 6% of the 61 ms During AI Output run: about 100 ms of the 2.0 s of evaluation in a turn. On that world the 147 KB `stats` data (12.3 ms a run, kept by every run) is the biggest fixed cost, far above the diet's gain; it is data, not built-in code, so the diet cannot reach it.
  - **Not measured.** Dropping a prelude also skips its data on the host (program assembly and the Snapshot build, about 2 ms a run on Fantasy Futanari). That share adds to the gain above.
  - **Engine by need, in the app** (few-huge-Scripts world, the 5 tell-only Scripts: 2 Before, 3 After; three baseline and three engine-by-need turns in alternation). Evaluation per turn, mean of three: Before 632 ms against 533 ms (−99 ms), After 403 ms against 354 ms (−49 ms), During AI Output unchanged (914 ms against 909 ms), so about 150 ms off the 1.9 s of evaluation. The turn's wall time fell 168 ms (5547 ms against 5379 ms). Ticket 08 decides whether this joins the diet.

**Stage 3: Worker**

- **A spike first:** QuickJS loads and runs in a module Worker in the web build, the Electron build and the Android APK, with both engines. It checks that a Worker's console output reaches the logs on each, and it measures the cost of the data each run ships at the large world's size (Q8). If shipping eats the gain on Asyncify runs, lazy HOST_READ round trips on those runs are the fallback, and the spike returns to the user (Q14).
- **What moves.** Only the sandbox run itself moves. Snapshot building, program assembly, result reading and landing stay on the main thread. Between runs that measured about 4 ms per run on Fantasy Futanari, and 14–23 ms on the large world after the memo, or 39–87 ms after a run that lands inventory or a tell.
- **The sandbox contract changes.** Today a caller passes a result reader and host functions that take QuickJS handles; handles cannot cross the Worker boundary. The Worker reads the result into a plain encoding that keeps today's distinctions (for example `undefined` against `NaN`), and the suites that mock the sandbox change with it.
- **Both engines in the Worker.** The Worker hosts the sync and Asyncify modules. The queue that makes Asyncify runs take turns moves into the Worker. The channel matches replies by request id, because a sync run (During AI Output, an on-call tool) can run while an Asyncify run waits on a prompt.
- **Host hooks fall into four kinds:**
  - **Shipped state:** placeholder rolls (values and weights per entry, rolled in the Worker) and money (the ledger, the stat-write readers and the currency and inventory rules run in the Worker; the settled ledger returns with the result).
  - **Shipped data:** HOST_READ, per Q8.
  - **Round trips:** `player` prompts that wait for an answer, on the Asyncify engine. The Worker channel needs a main-to-Worker reply mid-request, and no client timeout may kill a run held open by a prompt.
  - **Notify:** `player` tells, toasts and `show`, at every Timing. They are one-way and never wait; posting them before the result keeps today's order.
  - **Ticket 10 builds the full shapes on the main thread** (ticket 10 intent, 2026-12-18). Roll and money become shipped state with rule modules on the sandbox side, and HOST_READ builds every slot up front. Ticket 11 then only swaps the transport. The up-front build costs about 3 ms a run until ticket 11 moves evaluation off. Stat writes read the kept stat list; money's own stat moves land on any stat. The in-app Worker spike capture goes; the check page `scripts/workerSpike/` stays for the Android check.
- **Failure.** A Worker that fails to start or crashes mid-run yields a failure kind that the per-script catch does not swallow. The landing stops and reports an error; it never lands the rest of a chain. The Turn Landing keeps the turn: its narration and choices stay, the Scripts that did not run land nothing, and an error says Scripts stopped (user, 2026-12-19, before ticket 11). Ticket 11 intent: the crashed Timing's whole chain lands nothing, since a Script Landing is one unit; earlier Timings keep what they landed. The error is one game toast per crash, shared by every landing that crash fails. During AI Output keeps each streamed sentence; an On Call tool returns its empty result. The next run starts a fresh Worker. An engine that fails to load in the Worker is a sandbox failure too: the runs waiting on it fail, and the next run loads it again in the same Worker. A `messageerror` drops the Worker like a crash (ticket 13 intent, 2026-12-19).
- **Console.** The Worker does not forward `console.log` itself; the main thread logs the returned output, as it already does.
- **During AI Output** keeps its order: its queue is serial, and a retract moves its round on. The reveal per sentence waits on one extra hop to the Worker.
- The Worker file follows the `src/lib/<name>Worker.ts` convention and joins the Worker bundle test.
- **Spike results (ticket 09, 2026-12-18; shipping numbers in headless Chromium on the dev server, the check page also in Electron 42.5, one machine; `e2e/perf/worker-spike.spec.ts`, removed in ticket 10, and `worker-spike-page.spec.ts`).**
  - **Shipping does not eat the gain (Q8, Q14).** On the second fixture a run ships 1414 KB in 465 slots (every slot; the run reads 1.1 KB of it). Building every answer costs the main thread 2.7 ms (sync) and 3.3 ms (Asyncify) and the post's clone 0.7 ms: 3.4 ms and 4.0 ms a run, 6.4 ms at most, against 55.6 ms (sync) and 89.3 ms (Asyncify) of evaluation moved off. The Worker's transit (clone and deserialize together) is 4.3–5.0 ms. On the first fixture it is 0.4 ms against 9.2 ms. None of the 102 runs exceeds 50 ms or its moved-off evaluation, so lazy round trips stay unneeded. The moved-off figure still holds the roll, money and tell calls, which stay on the main thread.
  - **Workers run both engines.** In a module Worker on web and in Electron over `app://local`, both engines load (sync 15 ms, Asyncify 19–30 ms, once), and a replay of every captured run returns the result of the main-thread run that read the same shipped answers. QuickJS's wasm files load as separate assets in the Worker, from our test server on web and over `app://local` in Electron; how Cloudflare Pages serves them is not tried. The Worker's own `console.log` reaches the page's log on both.
  - **The channel works.** Replies match by request id: a sync run finishes while an Asyncify run waits on a prompt, and each gets its own reply.
  - **Not verified:** the Android APK (no device); the check page `scripts/workerSpike/` is the user's step, listed in the ticket.

**Two world shapes (Q10–Q12, Q15–Q16)**

- **Q10. The 50 ms gate covers both shapes, at different stages** (user, 2026-12-18, adopting the community-world proposal). A yield between runs cannot split one run. So on a world of a few huge Scripts, stage 1 records each slice but does not gate it; stage 3 gates every Script Chain and every During AI Output run on both fixtures.
- **Q11. During AI Output runs are in scope** (user, 2026-12-18). Each sentence's run blocks the stream. Stage 1 records them with the same slice measure; stage 3 moves them to the Worker. The promise is story 27, per Q15.
- **Q12. Prelude-diet gains are stated per shape, by time** (user, 2026-12-18). On the large world, the fixed part of each program is about 74 KB of preludes and about 200 KB of snapshot data, but author code is most of the evaluation time in the large runs.
- **Q15. Story 27 promises only the sandbox's share** (user, 2026-12-18, round-three D3). A During AI Output Script adds no main-thread stall over 50 ms per sentence. Smooth streaming outright needs the stream's own render work, which this spec excludes.
- **Q16. The second fixture's 50 ms gate turns on at stage 3, after the memo** (user, 2026-12-18, round-three D4). The memo is a dependency. After the memo, gaps of 39–87 ms still showed on a loaded, profiled machine, so the Worker spike confirms the bar before the gate turns on.
- **Outside the sandbox.** The quadratic `turn` scan on send is fixed apart from this spec.

**Glossary and ADR**

- With stage 1: the **Script Landing** entry's line that the Test Bench "runs it with nothing landed" is corrected; the Test Bench's check uses the chain's snapshot and its own walk, not the landing. The **Sandbox Snapshot** entry stays "taken once per Script" (Q2 dropped).
- Stage 3 adds an ADR: the sandbox runs off the main thread with both engines, the four hook kinds, shipped data, request ids, and the failure rule.

## Testing Decisions

A good test drives the public seam and asserts what a player or author would see: the landed stats, traits and writes, the error message, the slice length. It never asserts which thread ran a step or how a message was shaped.

- **Gate memo tests (Q13).** A draft write inside a land step shows at the next read. N readers of one state cost one evaluation. Every bundled world gives the same gate results with the memo as without it, after each write in a fixed sequence of store writes (trait toggle, stat changes, time advance, a move, a draft land step); the real sandbox is not needed, but each world's sequence must flip at least one gate verdict. No bundled world carries a gate, so the test adds gates over each world's own ids (Enabled, Lock and stat gates, and trait gates where the schema has them), never editing the world files. A key that misses a slice fails the draft-write test.
- **E2E slice gate, first fixture (Q3, Q5; stage 1).** Playwright plays two turns on a generated dev fixture shaped like Fantasy Futanari: 17 **Owners** linked to a blueprint group of 5 Scripts (2 Before the AI, 3 After the AI), plus a world Script, for 21 runs on send and 52 at the landing. The fixture prints its run counts, its average program size (about 100 KB) and its average evaluation time per run (about 8 ms), which must match Fantasy Futanari's. The gate reads the dev-only slice record on the second turn and fails when the longest slice exceeds 50 ms. It records the overlapping long tasks, the largest frame gap, and the chain and turn wall times. The ticket records its red-on-main number (the whole chain, about 230–650 ms) before the yield goes in. The fixture is generated, never a copy of a private world, and calibrated, not a structural copy: for example, the 2 Before the AI Scripts run for 10 Owners in play (21 with the world Script) and the 3 After the AI Scripts for all 17 (52). Printed size and time per run fall within ±15% of the targets; padded world data and fixed author work in the Scripts may reach them. A slice is the time between two real task breaks, so on main the whole chain is one slice. Prior art: the `layeredPerf` dev fixture and the throwaway handoff probe.
- **Second fixture (Q10, Q16; recorded from stage 1, gated at stage 3).** A generated world shaped from the large world's counts, never its text: 15 world Scripts of 13–547 KB (6 Before the AI, 8 After the AI, 1 During AI Output; the large world's start Script runs no turn), 72 entities, 65 traits, 55 locations, 210 items and 119 placeholders, with gated traits and entities like the original's. Most Scripts call `player`. It runs against the mock endpoint with a fixed reply of K sentences, so the During AI Output run count is fixed. A dev hook on the prompt store answers each prompt with a valid answer for its kind; the page is never polled. The fixture's Scripts never call `Math.random`. The fixture prints its runs per Timing, program sizes and per-run evaluation times against stated targets. Time spent waiting on the player is never counted in a slice. Per-run time comes from real author work, never from comment padding, and the targets (±25%) are checked in the browser, not in Node. Its size floor checks the Scripts' source size, never the built program, which the diets shrink on purpose (user, 2026-12-19, ticket 11). Its per-run evaluation targets are Before the AI 18–270 ms and After the AI 7–74 ms, since the diets and tickets 07–10 moved them (user, ticket 11). The dev prompt hook answers in a later task, as a player's click arrives, never in a microtask (user, ticket 11).
- **Interleave tests (stage 1).** Through the yield seam, a test forces a yield after run N and then: a panel stat write, an inventory write and an equip each wait and apply after the landing (Q6); a save waits or captures the pre-chain state; an unmount stops the chain at that yield and nothing writes afterwards; a Stop during the live After landing does not cancel it; a retract stops a During AI Output run's chain. Prior art: the Script Landing tests with a recording port (ADR-0020), the unmount-cancel rule.
- **Fake-timer audit (stage 1).** The suites that use fake timers and reach a Script Chain run green with the yield in.
- **Avatar step unit test (stage 1).** A frame after a long stall passes the ceiling, not the stall, to the mixer and the avatar. Removing the clamp fails it.
- **Prelude coverage test (stage 2).** Every bundled world's Scripts, plus a fixture that touches each global, writes through each writer and reaches globals dynamically, give the same results with the diet as without it, under a pinned random seed and placeholder pick. A prelude dropped from a run that uses it fails the test.
- **Script Landing tests (stage 3)** run against the Worker-backed sandbox through an in-process transport in Vitest, where no real Worker exists. The suites that mock the sandbox change with its contract. A sync run that finishes while an Asyncify run waits on a prompt gets its own reply.
- **Worker failure test (stage 3).** The Worker crashes mid-chain; the landing reports an error and lands no later Script.

## Out of Scope

- The main-thread work outside the Script Chain: the send handler, owner-pin reads in the turn runner, and React renders at the landing.
- What the gate memo leaves: followers that recompute on stream writes, and readers that re-render on each store write.
- The quadratic `turn` scan on send, fixed on its own.
- The Test Bench's script check, which still blocks the editor on a world this size.
- Reusing one QuickJS runtime across runs. A shared runtime measured no gain, and each run keeps a fresh runtime.
- Precompiled prelude code (not possible in quickjs-emscripten through 0.32.0).
- Patching or handing on a Sandbox Snapshot (Q2 dropped).
- A SharedArrayBuffer channel for synchronous hooks. It needs cross-origin isolation, which can break embedded images.
- Changing either measured world.

## Further Notes

- Evidence and raw numbers: `choices-handoff-hang.md` in the game-view-renders side-session notes, with all three review rounds summarized. The throwaway probe `e2e/perf/choices-handoff.spec.ts` (untracked; its newest copy, with the Long Animation Frame observer, `HANG_YIELD` and the marks output, is in the `_hang-base` worktree) reproduces the freeze on any world through `HANG_WORLD`; `HANG_AFTER=6000` waits long enough to catch the landing.
- The user's video showed freezes of 0.6–0.9 s in a dev build with DevTools open; the probe measured 300–780 ms on the same world in headless Chromium.
- Prototype yield, measured headless on Fantasy Futanari (MessageChannel, 8 ms budget): longest slice 26 ms (median 11), landing chain wall time 549–645 ms → 1246 ms, largest frame gap in a landing 367–883 ms → 117 ms.
- The community world's runs (Glowing Forest 0.9, a 30 MB download, kept outside the repo): `.scratch/gf-3.*`, `m3-base.*`, `m3-memo1.*` and `m3-memo2.*` in `_hang-base`. Those probes took Cancel on each `player` prompt, which fails the prompting runs and drops their writes, so their landing numbers undercount. The memo's hit rate there is inflated for the same reason; in real play, expect one miss per writing run. `Math.random` in the sandbox reseeds per run from `crypto.getRandomValues` unless a seed is passed.
- Proposed ticket order: 01 avatar ceiling (S) · 02 gate memo (S–M) · 03 first fixture, marks, slice recorder in the chain loop (M) · 04 second fixture, mock stream, dev prompt hook (M) · 05 yield, seam, stop checks, both-engine preload, Q6 queue, gate on for fixture 1 (L) · 06 human check on a real GPU, both shapes (S) · 07 prelude diet spike, per shape, with engine by need (S–M) · 08 prelude diet build and coverage test (L) · 09 Worker spike: both engines, shipped-data cost at the large world's size, request ids (M) · 12 stat data diet (M; after 08) · 10 sandbox contract change (L; after 12) · 11 Worker, hook kinds, failure rule, ADR, fixture-2 gate on (L; depends on 02).
