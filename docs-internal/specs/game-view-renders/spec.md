# Spec: Game View Renders

Status: done
Status note: 2026-12-18 · tickets 01–19 · last landing 43c168e3e. Review fixes in 56c147815 and 0a5334ea9. 4 gaps and 93 mutant-survivor lines deferred to the backlog. Gates green on 2026-12-18. The VRM snap at the choices handoff is not fixed; it is a separate effort.
Spec session: game-view-renders — spec

> Revised 2026-12-17 from an adversarial review (claims A1 to A20) and its mediation. The owner settled the three reopened rulings as Q22 to Q24 and confirmed the handshake change as Q25.

## Problem Statement

The **Playthrough Store** gave every slice its own hook, so a hook reader re-renders only on its own slices (ADR-0023). The game view does not use that yet. Ruling Q34 of the Playthrough Store spec left it as a separate effort.

Measured on 2026-12-17 at 39787dd2b, in a mounted game view:

| Write | Left | Middle | Right |
|---|---|---|---|
| A slice no panel reads (`earlyGo`, `contextMemoryIds`, `itemRedos`) | 1 | 1 | 1 |
| `globalStats` or `gameTime` | 2 | 2 | 2 |

Every panel render was driven by its parent. The causes:

- The game view reads 51 slices through one whole-state subscription, so it re-renders on every write.
- It renders the three panels inline and unmemoized. On one unrelated write, Left gets 4 new props, Middle 21 and Right 4. Of 35 function props, 23 are plain functions or inline arrows; the rest are JSX slots and stable callbacks.
- GameplayContext is one memoized object. It holds the messages on the page, the input box, read-aloud playback and the reveal flags. All three panels read it, so each change re-renders the game view and all three panels.
  - Each keystroke changes it.
  - Each streamed sentence changes it. The sentence is written to the history, and an effect then copies the page's messages into the context. The revealing text itself is in a separate store and does not pass through the context.
  - Read-aloud playback is an engine, not a field. It returns a new object on each render and writes its position on each animation frame while it plays. While read-aloud plays, each frame re-renders every reader of the context.
- At least ten effects in the game view call setState after a store write's render. A `globalStats` or `gameTime` write costs two renders for that reason. Some of these effects are deliberate handshakes: the turn snapshot, the autosave, the re-send after a regenerate and the cleanup between turns.
- The slice hook itself re-renders its reader on some writes to other slices, and twice on the first write to its own slice. Each store write calls setState on each subscriber, and React does not always skip an equal value. ADR-0023's "never on the rest" line is not true today.
- Of the 51 slices, the game view's own render needs 8 directly. 17 reach render only as the chip scene hook's argument, 11 reach only a panel prop, 4 feed only effects and 11 feed only handlers. That count covers the direct reads only. The game view also subscribes through composite hooks: the resolved world (10 slices), seven viewed-slice hooks, the page, the stat delta bars, the play log and the calendar.
- The handlers close over render values. The **Turn Replay** port mixes store reads with render closures, a stale-value risk. The mention cards' pick and correct callbacks close over the history and the readings, the same risk.
- The handlers also read inputs that are in no store: the authored world, the library persona, the placeholder session, the **Action List Runner** and the **Background Pass Queue**.

## Solution

Players see no change (Q8). Panels re-render only when what they show changes.

- The slice hook compares before it sets state, so a reader renders once on a write to its slice and never on another (Q5, Q21).
- Each panel reads its own slices. The game view passes only layout props (Q1).
- The UI state moves out of GameplayContext into a **Game View Store**, a second slice store with per-value hooks (Q2, Q20).
- The game view subscribes per slice to what its own render needs and nothing else (Q4, Q9, Q10).
- The handlers move into **Game Actions** modules that read both stores when they run. One context gives the panels a stable actions object (Q12 to Q15).
- One write costs one render (Q21).
- `React.memo` on the three panels and a permanent render-count guard land before the handler bodies move (Q3, Q5, Q24).

## Rulings

Q7 and Q11 were not asked. An amendment names the review claim whose evidence reopened the ruling.

| Q | Ruling |
|---|---|
| Q1 | Handlers read the stores when they run, not from render closures, so they are stable with no dependency lists. Turn actions live in one stable actions object that panels take from a context. Each panel reads its own slices through hooks. The game view passes only layout props (placement, rail state, drawer state). `React.memo` wraps each panel as a backstop. The user asked for the cleanest option regardless of effort. **Amended on A10's evidence:** two providers and four slots take game-view state that is in no store today. That state gets a home first (see Implementation Decisions, The game view), so that a panel has a source to read. |
| Q2 | GameplayContext's state fields move into a second slice store with per-value hooks, the same mechanism as the Playthrough Store. Its calls (save, load, autosave) stay in a context as stable functions. Refs such as the log's end stay refs. This reopens ADR-0023's "UI state stays in React" line on the new evidence of the render counts, so the effort amends that ADR. The user asked for the cleanest option regardless of effort. **Amended on A4's evidence:** read-aloud playback is an engine, not a state field. It keeps one owner in its own small context, as ADR-0023 rules. Its calls are stable. Its position, active sentence and playback flags become Game View Store fields. **Amended on A18's evidence:** the save and load calls are not stable today; this effort makes them stable. |
| Q3 | A permanent mounted render-count guard test is the done bar. |
| Q4 | The game view's own renders are in scope, not only the panels'. |
| Q5 | The guard covers both stores. Each panel renders zero times on a write to a Playthrough Store slice or Game View Store field it does not read, and on a write to one it reads it renders exactly once (Q21). Left and Right render zero times per keystroke in the input box. **Amended on A1's evidence:** a panel render is one run of the panel's own function. The guard counts inside the memo boundary. A descendant's own render does not count (Q6). **Amended on A2's evidence:** the slice hook fix lands before any other ticket, because these counts are false without it. **Amended on A4's evidence:** Left and Right render zero times per read-aloud playback frame. **Amended on A15's evidence:** the guard covers desktop docked, desktop collapsed with the drawer open, and mobile. It counts per mounted panel instance. |
| Q6 | `React.memo` goes on the three panels only. Their children get no blanket memo; a child gets one only when a later measurement shows it hot. |
| Q8 | Zero visible change. "Change" means anything the player sees differ: a value, a label, or when it updates. A panel value that was fresh only because an unrelated write re-rendered it, and goes stale once memoized, is a bug in this refactor, fixed by subscribing to what it shows. The existing mounted suites are the parity net; a break there is a regression, never a test to adjust. **Amended on A3's evidence:** the suites cannot compile unchanged, because tests pass and assert on props that Q1 removes and mock fields that Q2 moves. The contract is: test steps and assertions never change. Test helper modules may change, and they keep their member names. A mock declaration may change its target. Each ticket lists the helpers and mock declarations it touches. |
| Q9 | The game view drops its whole-state subscription and follows one rule. Per-slice hooks for what its render needs. A slice that only reaches a panel moves into that panel. A slice only handlers read is read from the store when the handler runs. Each effect subscribes to its own slices. **Amended by Q22.** |
| Q10 | The chip scene hook takes a getter that reads the store when a Settings Tools or Help snapshot is built, so its 17 slices leave the game view's subscriptions. The ticket first verifies that no snapshot is read during render. **Amended on A6's evidence:** that check fails today. The Settings prompt preview builds a **Chip Scene** in render. The preview stays live (Q8): Settings takes a getter and a subscription, and rebuilds the values only while the preview is on show. The tool and Help snapshots use the existing pure play reads over the committed store state. |
| Q12 | The handler bodies move into modules in this effort. They do not stay in the game view. |
| Q13 | Game Actions follow the landing pattern of ADR-0023. Each action is a module function over the Playthrough Store, the Game View Store and a port that holds effects only. One context hands the panels the bound object, built once per mounted game and stable for its life. **Amended on A9's evidence:** an action also needs inputs that are in no store. It takes a play context as a separate input, read when the action runs. The port stays effects-only. |
| Q14 | Four families, each with its own module, port and tests: turn actions (send, regenerate, rollback, abort, regenerate choices, regenerate stats), scene image actions, page and history actions, and clock and panel actions. **Amended by Q23.** |
| Q15 | Run-control state that is React state in the game view today (the scene image job, abort controllers, the current page, held choices and the like) moves into the Game View Store. Settings reach the modules through a getter on the port. The game view keeps no handler state. **Amended on A8's evidence:** abort controllers and held choices are refs today, and Q2 keeps refs out of the store. The rule is: a value that a panel or the game view renders becomes a Game View Store field. A mutable handle that nothing renders goes into a run-control holder that Game Actions own, one per mounted game. Dialog open flags and layout state stay in the game view. The game view still keeps no handler state. |
| Q16 | This effort closes both ports ADR-0023 lists as open: the Turn Replay port and the **Action List Runner**'s port read the stores when they run, not render values. |
| Q17 | The mention cards' pick and correct callbacks read the stores when they run. The mention cards provider's value is stable across writes. **Amended on A13's evidence:** the provider's value already omits both callbacks, so they cost no card render today. The ruling stands for stale reads only. |
| Q18 | Each moved action gets unmounted tests over a real Playthrough Store, a real Game View Store and a recording port. The mounted suites stay as the parity net. |
| Q19 | `React.memo` on the panels and the render-count guard land last. Each earlier ticket is a pure refactor the parity suites check. **Replaced by Q24.** |
| Q20 | Glossary names: **Game View Store** for the UI slice store, **Game Actions** for the action modules. |
| Q21 | No effect calls setState after a store write's render. Such an effect becomes a derived read, or a store subscription that writes once. One write costs one render. **Amended on A7's evidence:** the game view holds at least ten such effects, not one, and some are ordering handshakes. Implementation Decisions lists each one with its target form. A handshake becomes a step of the action that needs it. The turn snapshot's content and the saved bytes stay equal. **Amended on A2's evidence:** the slice hook fix is part of this ruling. |
| Q22 | (A5 evidence, reopens Q4 and Q9) Q9's rule covers the composite hooks too: the resolved world, the viewed-slice hooks and the rest. The guard asserts the game view's own render count, so Q4 has a done bar. |
| Q23 | (A11 evidence, reopens Q14) A fifth family, narration tools, takes memory, diary and read-aloud regenerate, the slash commands, the narration rescan and the mention correction. The location offer and the Action List tray join clock and panel actions. The family name Game Actions stands. |
| Q24 | (A1, A2, A3 evidence, replaces Q19's order) Ticket order: the slice hook fix; the Game View Store; the panels read their own state behind stable wrappers; `React.memo` and the guard; then the handler bodies move into modules, one family per ticket. The guard catches staleness during the body moves. |
| Q25 | (A7 evidence, confirms Q21's amendment under Q8) The deferred turn snapshot, the autosave after a turn and the regenerate re-send become steps of the turn action. Their internal order may change. The snapshot content and the saved bytes stay equal, and the player sees no change. |
| Q26 | (ticket 01 question) The slice hook fix covers only the per-slice hooks. The Playthrough selector hook stays as it is: it already compares before it schedules a render. The whole-state hook leaves the game view in ticket 13. If ticket 06's guard shows an extra render from a selector reader, ticket 06 fixes it. |
| Q27 | (ticket 02 question) Ticket 02 keeps the page's messages as an interim Game View Store field, written by the same effect. Ticket 05 replaces it with the derived read in Middle and deletes the field. The save-load counter is a Game View Store field. The settle after a loaded save stays an effect until ticket 05. The read-aloud hook keeps the engine and its refs, writes position, duration, paused, ended, the active sentence and the sentence texts into the store, and gives its calls one identity by reading refs. The engine's context exposes the calls only. The record is an amendment to ADR-0023, not a new ADR. |
| Q28 | (ticket 03 question) Action callbacks move to the five families. Dialog openers, the story width and the tab, rail and drawer callbacks stay panel props for ticket 04. Dismissing the trait cascade writes the store, so it is a clock and panel action. Turn actions also take the key press. Narration tools take the mention pick and correct. The run-control holder owns the game view's abort, running-turn, re-roll and held-choice refs from ticket 03 on. The play context is a typed latest-value holder for the authored world, the library persona, the placeholder session, the Action List Runner and the Background Pass Queue. The family stubs call latest-value refs that a layout effect refreshes, never a write during render. |
| Q29 | (ticket 05 question) The look stats, look traits and stat switches stay Game View Store fields as a cache: one store subscription on their source slices writes them once, because tests stage and read them and a look cannot be turned back into slices (Q8). The game view keeps its shared memos until ticket 13. The page's messages field, its effect and its save-fixture row go; the panel test helper keeps its member name and stages the history and page. One store subscription writes the ambient sound field, and the two imperative writers go. The like prompt reads a committed-turn count field. The settle after a loaded save stays one effect, keyed on the load counter and persona readiness only and reading the stores when it runs, because it must wait for the library persona; this changes that row's target form. The Settings preview subscribes inside Settings while its preview is on show. |
| Q30 | (ticket 04 question) Panels keep stable callbacks and layout values as props: dialog openers, story width, tab, rail and drawer values and callbacks, and the Left row's start and end. Every prop that stays keeps its identity across an unrelated write. The game view's scene image, live turn, choices-ready, request, tool lookup, prompt size, command, location offer, read-aloud generation, list-busy and stat callout state become Game View Store fields. The memory bar reads one reading field that a store subscription computes through the latest trim closure until ticket 11 replaces it. The story slots become components that Middle renders. The callouts provider goes; the right panel's rows read the callouts field. The mention cards provider moves into a host that wraps Middle. Ticket 04 adds the Action List landing to the play inputs; ticket 11 builds on it. |
| Q31 | (ticket 06 question) A panel-actions parity test relied on a choices write rendering Right, the render the memo removes. Its loop gains one clock write that Right reads, and every assertion stays, so it still checks that the inventory settle keeps its identity across Right's renders. This is the one test step the effort changes against Q8, on the evidence that the step's precondition is the ticket's target. |
| Q32 | (user, after ticket 04) The memory bar's context window and reserve stay live during a turn, as before ticket 04; only its history numbers hold until the turn ends. |
| Q33 | (ticket 08 question) Each family module exports a function over its own deps object (stores, port, play context), as ticket 07 landed it; the game view passes the result through the bound delegate until ticket 13. Ticket 08 owns the location change helper and the entity offer field on the run-control holder; the turn reuses both. A store write such as a log entry is no port member. The play inputs carry the values the play reads are built from (the play world, the placeholder session, the verbatim turn count, the scene switches), and one module function builds the reads from them at call time; no closure of render values goes on the play inputs. Ticket 08 owns that function. |
| Q35 | (user, on ticket 11's measure: about 3,360 lines in one move) Ticket 11 splits into four, in landing order: 11 turn reads, 14 turn transport and reveal, 15 turn landing (after 09, whose module the commit calls), and 16 send and abort. Ticket 10 waits for 11's reads; ticket 12 waits for 16. |
| Q36 | (ticket 09 question) The scene image pipeline (cast, subject tags, tag and image requests) moves into its module with the four handlers. Its tag caches and the queued manual click live on the run-control holder; a watch the module exports replays the queued click on a store change. The turn commit calls the module's run function, exported beside the bound actions. Until ticket 11 lands, the context values and the standalone pass input reach the module through named port members; ticket 15 replaces them with ticket 11's reads. |
| Q34 | (ticket 11 question) The shared turn helpers (context values, history trim, landing, AI request and the rest) move into module functions with the send and abort bodies, per Q12; no latest-value kit of render closures stays. Ticket 11 owns them, and tickets 10 and 12 reuse them. A send reads the stores once at its start and keeps that start state where the closure froze it; mid-turn store reads stay live. Send's snapshot, count, autosave and cleanup become direct steps; the deferred snapshot hook and the re-send and cleanup effects stay for ticket 12's callers. |
| Q37 | (ticket 14 question) The turn transport moves into a module with its sinks, the landing and the failure report. Its mutable handles live on the run-control holder. The AI-context viewer's debug turns become a Game View Store field, and every writer writes it. Two temporary port members stay: the unpaired-turn discard (ticket 16 replaces it, since it reads the send's start state) and the During AI Output run opener (ticket 15 replaces it with the stat-code prepare). Ticket 14 owns the exported reveal port type; the reveal hooks stay in the game view, and ticket 10 reuses the type. |
| Q38 | (ticket 10 question) The narration tools move into their module per Q33; the slash-command timers go on the run-control holder. Ticket 10 owns the read-aloud busy and progress wrapper, and the auto-narration path reuses it. The name exclusions and the present-ids read are shared reads beside the play reads, owned by ticket 10. Until ticket 14 lands, the AI request and the reveal reach ticket 10's module through port members; whichever of 10 and 14 lands second converts the other's temporary members. |
| Q39 | (ticket 15 question) The turn landing moves into one family module per Q33: the landing builder, the commit, the stat-code steps, the Script Landing with its context and port, the Inventory pass, the switch runs and the Action List landing. The commit's script context reads the stores at call time; effects that are no store write stay port members. The During AI Output opener moves into the transport, which takes the landing family as a dep. The cleanup between turns becomes a module function, and its refs go on the run-control holder. The deferred snapshot hook and the running turn's end and discard stay temporary port members until ticket 16. The Turn Replay port only points at the module functions; ticket 12 moves its own reads. |
| Q40 | (ticket 16 question) The send's start record (store snapshot, play inputs, settings, read-aloud gate, reveal mode, chat layout) rides on the running turn. Only the turn's own call paths take it: its keyed requests and its landing runs. A run the player fires mid-turn reads live values, as before ticket 11. The commit calls a landed step that takes the snapshot, bumps the committed-turn count and autosaves, before the scene image; the saved bytes stay equal. The send runs the cleanup between turns in its finally; the effect stays for rollback and regenerate. Send, key press and abort move into the turn actions module; rollback, regenerate, the re-rolls and the drawn Opening's start stay for ticket 12. The saved-bytes record comes from the build before ticket 15, whose stat-code log stamps followed the store clock; restoring the start values returns them. |
| Q41 | (ticket 12 question) Rollback and regenerate run the cleanup between turns directly; the cleanup effect stays for the other history writers, and ticket 13 decides its fate. The page-one redraw inside regenerate is a direct call. The new-game seed keeps its one-render wait, because the placeholder session is GameplayContext state that the play inputs see only after the refresh. A regenerate's re-send is direct unless its restore changes the persona; then it waits one render for the session persona to follow. The session persona stays outside this effort. |
| Q42 | (ticket 12 review, user on item 2) A page-one redraw's re-send is direct unless the redraw changes the start-weather flag; then it waits one render, as Q41 does for the persona. A save from before v3.10.0 has no saved Opening action, so its opening turn's re-roll drew a random cue from the view's opening session. The save decode fills the missing action with the stand-in when the history holds the opening turn, and the re-roll's draw fallback goes. |
| Q43 | (ticket 13 question) The view's derived memos become call-time play reads; only a value that a panel or the view renders becomes a Game View Store field, written by one store subscription. The `latest()` delegate, its binding argument and the family refresh go; the port proxies for render-scoped members stay. One guarded store subscription in the Game Actions provider replaces the cleanup-between-turns effect, so a load and an edit keep their cleanup. |
| Q44 | (user, after ticket 13's triage) One more ticket, 17, finishes the game view's zero-render bar: the Tools and Help snapshots read the stores at call time first, then the composite hook reads leave the render, with the `bodyPicks` subscription beside them. The type import from components (ticket 13's AC7) is dropped: it is type-only and would churn nine save-type snapshots. |
| Q45 | (user, on ticket 17's question) Zero view renders on clock and stat writes needs the backdrop and weather out of the view, which Out of Scope excluded; the user moved them into scope. The backdrop and the weather layers become one component over their own slices; each dialog with store-derived props gets a small wrapper; the layout stays. The view drops the resolved-world hook and reads names at call time. The rail's change dots move to a Game Actions watch that keeps the dot set in a Game View Store field. The render guard counts view renders at the Game Actions provider. |
| Q46 | (user, after the choices-handoff diagnosis, 2026-12-18) The narration-to-choices handoff drops frames: 2–4 at the choices request and about 10 at the landing. Two more tickets fix it. Ticket 18 moves the `debugTurns` read into the AI Context dialog; this reopens the row in ticket 17's Landed table that kept it in the view, on new evidence (60 → 42 ms React at the request). Ticket 19 removes the landing's `GameplayProvider` and `SettingsProvider` writes. |
| Q47 | (spec session, ticket 18) The AI Context dialog keeps its search, page, folds, highlight mode, legend toggles and "current context only" across a close and reopen, as it does today. They become Game View Store fields that only the dialog body reads. The dialog body writes them only while it is open, so no always-mounted wrapper is needed and a closed dialog renders nothing. |
| Q48 | (spec session, ticket 19) A landing write that a reader other than the view needs stays, but it moves off the provider value to a store slice or a narrow subscription, so only that reader renders. The handoff probe stays untracked and belongs to the diagnosis session; ticket 19 runs a copy, and its before and after numbers go in Landed. Ticket 19 lands after ticket 18: once 19's provider fixes are in, the only view render left at the landing is 18's `debugTurns` read, and 19's guard asserts zero. |

## User Stories

1. As a player, I want every turn, re-roll, rollback and regenerate to behave exactly as today, so that the refactor changes nothing I see.
2. As a player, I want the narration to stream as smoothly as today or better, so that reading is never choppy.
3. As a player, I want typing in the input box to stay responsive in a long game, so that keystrokes never lag.
4. As a player, I want the side panels to stay still while narration streams, so that what I am reading in them does not flicker or reset.
5. As a player, I want every panel value to stay current, so that no stat, clock, item or entity row shows a stale value.
6. As a player, I want the panel tabs, scroll positions and open rows to stay where I left them, so that a background write never moves what I am using.
7. As a player, I want read-aloud highlighting to keep pace with the voice, so that the follow-along stays in sync.
8. As a player, I want the scene image buttons, progress and cancel to work as today, so that image generation is unchanged.
9. As a player, I want page changes and history browsing to work as today, so that older turns read the same.
10. As a player, I want the clock controls and Wait to work as today, so that time moves the same way.
11. As a player, I want trait toggles, world options and persona changes in the right panel to work as today, so that my choices apply the same way.
12. As a player, I want the Action List tray, undo and hide to work as today, so that my panel actions are safe.
13. As a player, I want character mention cards, their picks and corrections to work as today, so that correcting a mention is unchanged.
14. As a player, I want Stop to stop a turn as today, so that aborting is reliable.
15. As a player, I want saves, loads and autosaves to behave as today, so that my progress is safe.
16. As a player on mobile, I want the panel stage and drawers to behave as today, so that the small-screen layout is unchanged.
17. As a player on a slow machine, I want fewer wasted renders per turn, so that the game stays usable.
18. As a developer, I want each panel to read its own slices, so that I can see what a panel shows from the panel alone.
19. As a developer, I want the game view to subscribe only to what its own render needs, so that a store write it does not show costs it nothing.
20. As a developer, I want UI state in a slice store with per-value hooks, so that a new field never makes every reader re-render.
21. As a developer, I want handlers that read the stores when they run, so that no handler acts on a stale render value.
22. As a developer, I want the actions object stable for a mounted game's life, so that memoized panels hold.
23. As a developer, I want each Game Actions family testable without mounting the game view, so that a test is fast and exact.
24. As a developer, I want the Turn Replay and Action List Runner ports to read the stores, so that ADR-0023's open backlog closes.
25. As a developer, I want one write to cost one render, so that an effect never doubles the work.
26. As a developer, I want a guard test that fails when a new unstable prop or whole-state read returns, so that the win holds.
27. As a developer, I want the guard to name the panel and the write that rendered it, so that a regression is quick to find.
28. As a developer, I want the mention cards' callbacks to read the stores when they run, so that a pick or a correction never acts on a stale reading.
29. As a developer, I want settings to reach the actions through a port getter, so that a module never closes over a stale setting.
30. As a developer, I want the run-control state in one place that the actions own, so that the actions and the panels read one copy.
31. As a developer, I want ADR-0023 amended where UI state moves out of React, so that the record matches the code.
32. As a developer, I want the glossary to define the Game View Store and Game Actions, so that specs and code share the words.
33. As a Test Bench user, I want the Test Bench to make its own stores as today, so that it still runs isolated.
34. As a player, I want the side panels to stay still while read-aloud plays, so that playback costs them nothing.
35. As a developer, I want a slice hook that renders its reader only on its own slice, so that the guard's counts are true.
36. As a developer, I want the prompt probes to drive the bound send action, so that a probe never waits for a render to refresh a closure.

## Implementation Decisions

**The slice hook**
- The hook compares the slice's value with the last value it scheduled, and sets state only on a difference. A write still schedules its render and never forces a synchronous one, as ADR-0023 requires.
- A reader renders exactly once on a write to its slice, and zero times on a write to another slice, in any write order.
- The hook accepts any slice store, so the Game View Store uses the same hook.
- This is the first ticket. Every later count depends on it.

**Game View Store**
- A second slice store built on the same slice-store module as the Playthrough Store. One exists for each mounted game; tests make their own. No module-level store.
- It holds GameplayContext's state fields: the input box and its attachments, reveal and settle flags, flashing, the user page, the active tab and trait view, the selected entity, edit mode, image indexes, look and view toggles, the last save name.
- It holds the read-aloud values a reader shows: position, duration, paused, ended, the active sentence and the sentence texts. The engine stays in its own small context with stable calls (Q2).
- It holds the game view state that a panel or a slot renders (Q1, Q15): the scene image job, progress and preview frame; the live turn and what it shows; the choices-ready flag; the request type, the tool lookups and the turn start time; the last prompt size and the memory bar's last readings; the committed-turn count; the stat callouts in view; the command preview.
- It does not hold the messages on the page. Middle derives them from the history and the page (Q21).
- Readers use per-value hooks, as with the Playthrough Store. Writes go through the store's setters. A reader outside a game uses an optional hook that returns nothing.
- GameplayContext keeps only stable calls (save, load, autosave, save and load of a game state) and refs. The calls keep one identity for the game's life and read their inputs when they run. Its value is stable across state writes.
- Nothing here is saved. The save shape does not change.

**The game view**
- It drops the whole-state subscription. It reads with per-slice hooks only what its own render needs (Q9, Q10). The slice map counted 8 direct reads. The ticket records the final list.
- The composite hooks (the resolved world, the viewed-slice hooks, the page, the stat delta bars, the play log, the calendar) keep the game view subscribed to about 25 slices. Q9's rule covers them too (Q22): each read moves to the render, panel, call time or effect that needs it.
- Panel-only values move into the panels: the memory bar's inputs, the scene images, the Action List, the trait cascade and the like.
- The mention card rows and colors are derived in a component that wraps Middle and reads its own slices. The stat callouts become a Game View Store field that the right panel's rows read. Neither provider takes a value from the game view's render.
- It passes the panels only layout props: placement, rail and drawer state, the panel's tab request.
- JSX slot props that depend on state (story card, memory bar, progress bar, like prompt, location offer, Action List tray, badge lines) move into the panel that shows them, or become their own component that reads its own state. Their inputs are Game View Store fields (see above).
- Dialog open flags and layout state stay in the game view.
- No effect sets state after a write's render (Q21). Each effect that does so today takes the form in this table.

| Effect today | Target form |
|---|---|
| The player's look stats, each entity's look traits and each entity's stat switches (three effects) | One shared derived read that the Avatar readers call |
| The messages on the page, copied on each history write | A derived read in Middle |
| The ambient sound follows the viewed location | A store subscription that writes once |
| The cleanup between turns (unsent lists, attachments, script tells, mention readings) | One cleanup step that Game Actions run when a turn ends, fails, rolls back or is regenerated |
| The deferred turn snapshot and the committed-turn count | A step of the turn action after the landing's last write. Store writes apply at once, so the step needs no render wait |
| The autosave after a committed turn | A step of the turn action after the snapshot step |
| The like prompt's ask on a committed turn | A read of the committed-turn count field |
| The re-send after a regenerate, and the start of a drawn Opening | A direct call after the restore, inside the action |
| The settle after a loaded save | A step after the load completes |
| The Settings preview values and tool snapshot, lent through the dialog host | A getter and a subscription that Settings reads while the preview is on show (Q10) |

- Parity bar for the handshake rows: for the same play, the snapshot holds the same state and the save holds the same bytes as today.

**Game Actions**
- Five module families (Q14, Q23). Each action is a function over the Playthrough Store, the Game View Store, an effects-only port and a play context, as the landings are (ADR-0023).
- Narration tools (Q23): memory regenerate, diary regenerate, read-aloud regenerate, the slash commands and their preview, the narration rescan, the mention correction. Clock and panel actions also take the location offer's Go and Dismiss and the Action List tray's undo and hide. The dialog openers and the story width call write no store; they are view calls, not Game Actions.
- A port holds effects outside the stores: AI requests, read-aloud, toasts, reveal timing, scene image requests, player prompts, a settings getter.
- The play context holds the inputs that are in no store: the authored world, the library persona, the placeholder session, and the rest of ADR-0023's named play context. An action reads it when it runs. The context that provides Game Actions keeps it current.
- The Action List Runner and the Background Pass Queue exist before the first action can run. The bound actions object reaches them when an action runs, never through a value captured at build time.
- A run-control holder, one per mounted game, holds the mutable handles: abort controllers, the running turn, the re-roll handles, the held choices. Game Actions own it. It is not a store, and nothing renders from it.
- One context provides the bound actions object. It is built once per mounted game and keeps its identity for the game's life.
- Handlers read the stores when they run. Values the game view computes in render today only for handlers (the stat request count, the stat code placeholders, the authored script data and the render-time ref mirrors) become pure reads at call time.
- The Turn Replay and Action List Runner ports read the stores, not render values (Q16).
- The mention cards' pick and correct callbacks become call-time reads (Q17).
- The dev probe hook drives the bound send action and reads the run-control holder. Its wait for a refreshed closure goes away. The turn-actions ticket owns this change.

**Panels**
- Left, Middle and Right are wrapped in `React.memo` in the ticket before the body moves (Q24). Children get no blanket memo (Q6).
- Each panel exports its unwrapped function beside the memoized one, so that the guard can count inside the memo boundary (Q5).
- Each panel reads its slices and Game View Store fields through hooks, and its actions from the Game Actions context.

**Records**
- ADR-0023 gets an amendment with these edits:
  - "GameplayContext holds only UI state and the save and load calls" becomes: it holds only the save and load calls and refs.
  - "UI state stays in React" becomes: UI state is in the Game View Store.
  - The read-aloud line stays, and the code now matches it: playback keeps one owner in a small context.
  - "Each hook re-renders its reader on the slices it reads, never on the rest" stays, with a note that the slice hook fix in this effort makes it true.
  - The run-control line changes: a landing takes run control from the Game Actions run-control holder, not from the view.
  - The two open ports close.
- A new ADR records Game Actions and the Game View Store, or the amendment carries both; the implementing ticket picks one.
- The glossary gains **Game View Store** and **Game Actions**. The Playthrough Store entry's last sentence changes: UI state is in the Game View Store, not in GameplayContext.

## Testing Decisions

A good test drives the real stores and asserts on what a player or a caller sees: store values, port calls, rendered text, render counts. It never asserts on a hook's internals or a mock of the code under test.

**Seam 0: the slice hook (unit).** A test mounts two readers of two slices over a real slice store. It asserts one render on a write to a reader's slice and zero on a write to the other slice, across these orders: the first write after mount, repeated writes to one slice, and alternating writes. The test is proven to bite: restore the unconditional setState and watch it fail.

**Seam 1: the render guard (mounted).** The game view mounts through the existing harness. A module mock replaces each panel with a memoized wrapper that counts runs of the panel's own unwrapped function. The count point is inside the memo boundary. A count outside it rises on each game view render and can never read zero. A descendant's own render does not count. The guard asserts:
- zero renders per panel on a write to a Playthrough Store slice it does not read;
- exactly one render on a write to one it reads;
- zero renders per panel on a Game View Store field it does not read;
- zero Left and Right renders per keystroke in the input box;
- zero Left and Right renders per read-aloud playback frame.

The guard runs in three layouts: desktop docked, desktop collapsed with the right drawer open, and mobile. It counts each mounted panel instance.
The failure message names the panel, the layout and the write. Each assertion is proven to bite: re-add one inline arrow prop or one whole-state read and watch it fail.

The guard also asserts the game view's own render count (Q22): zero on a write to a slice its render does not read.

**Seam 2: Game Actions (unmounted).** Each action runs over a real Playthrough Store, a real Game View Store, a recording port and a test play context, as the landing tests do with their fake ports. Tests assert on store state and recorded effects. Each family covers its actions' main path, Stop or abort, and the call-time read (a write between binding and calling is seen). The turn actions' tests also assert the handshake parity bar: the snapshot content after a turn, a regenerate and a rollback.

**Seam 3: parity (mounted).** The existing GameViewer and GamePanels suites, about 150 files, keep every test step and every assertion (Q8). Two things may change:
- Test helper modules. The gameplay probe keeps its member names and reads the Game View Store. The panel render helpers keep today's prop names; they stage a named value into a store and supply a recording Game Actions context whose spies keep today's handler names.
- Mock declarations. A mock of a GameplayContext UI field becomes a mock of the Game View Store hook for that field.

A failure after those edits is a regression. Each ticket lists the helpers and mock declarations it touches.

The 2026-12-17 measurement script is the starting point for seam 1. It lives outside the repo in the session notes; the guard ticket rewrites it as a real test. That script counts outside the memo boundary; the guard does not.

## Out of Scope

- Blanket memo on panel children (Q6).
- Moving the game view's layout into components. (Q45 moved the backdrop, the weather view and the dialog inputs.)
- Changes to the save shape, the export shape or the version.
- Any visible change, including timing (Q8).
- Landing modules beyond the two open ports (Q16).
- A store library, or a synchronous-render store hook. The slice hook keeps its setState bridge (ADR-0023).

## Further Notes

- Source: the Playthrough Store spec's ruling Q34 and ADR-0023.
- The measurement ran at 39787dd2b. Ticket line numbers come from the slice-read map at the same commit and drift as tickets land.
- The slice-read map counted the game view's direct reads only. It did not count the composite hooks.
- The send action is the largest move: about 800 lines that close over about 17 slices. With rollback, regenerate, the re-rolls and the scene image actions, the moves total several thousand lines.
- The repo runs React 19.3.1. The slice hook and guard experiments ran on that version.
- The review, its mediation and the experiment scripts are in the session notes, outside the repo.
