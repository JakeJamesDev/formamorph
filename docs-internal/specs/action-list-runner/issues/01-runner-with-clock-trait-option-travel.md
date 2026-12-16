# 01: The Action List Runner With Clock, Trait, Option and Travel

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: the Runner owns the busy count across async runs, two list writes in one tick, and its end at unmount (Q2, Q6, lifetime).

**What to build:** the **Action List Runner** exists, and four kinds enter through it: the clock edit, the trait switch, the Option change and travel. Undo of the newest entry goes through it too. Players see no change: those controls already refuse on a past page.

The Runner's interface is act, undo, busy, the unlisted run, and dispose (spec, Implementation Decisions). It runs one guard (Q4), reverses the newest single entry, takes the snapshot in the same tick as the call, lands through the kind's handler, and adds the entry at once (Q6). The list stays in GameplayContext; the port's setter takes an updater (Q2). One Runner lives per mounted view, and dispose ends it. The view subscribes to busy. The pure list module stays the Runner's internal seam (Q8).

The four handlers follow the spec's differences table. Undo extras and act-only extras exist on the handler contract; this ticket's kinds use none.

- [x] The clock, trait, Option and travel handlers and undo enter through the Runner; the view's copies of the protocol for these four are gone. (`setClockTo`, `toggleTrait`, `changeWorldOption`, `travel` and `undoNewestAction` call `listRunner`; the handlers live in `listHandlers`.)
- [x] Module tests with a recording port cover, per kind: the guard's three refusals, reverse on the newest single entry, snapshot before land, add after land, and an unlanded action listing nothing. (`actionListRunner.test.ts`, `describe.each` per kind; Option has no reverse rule, so its change back is tested through the merge.)
- [x] Module tests show the entry joins at once and busy holds until its runs finish, with a second act and an undo refused meanwhile. ("busy › lists the entry at once…")
- [x] A module test shows two acts in one tick both list. ("two acts in one tick", through the real list cell with writes queued until render)
- [x] A module test shows a late run after dispose changes neither busy nor the list. ("dispose › ignores a run that finishes later…")
- [x] Protocol-only cases for these four kinds move from the mounted files to the Runner's tests. One mounted test per kind stays, and every mounted case that proves what restore brings back stays (Q7). (Travel's "trip straight back" moved; the clock round trips assert restored regen and an Effect, and the trait round trip asserts no switch-off script, so they stay.)
- [x] The view's other kinds (stat, item edit, inventory, persona) and the re-land still work as before. (The mounted actionList, actionListMoves, clockWait, worldOptions, rerollList, stoppedTurnList, panelActions and itemEdit files: 77 pass.)

## Landed

Five guards were re-broken and each failed its test: the cell's own-write read, the busy refusal, the dispose check, the snapshot order and the unlanded answer.

**Not verified**
- None.

**For you**
- Nothing a player sees changes. To check by hand: a clock wait, a trait toggle, an Option change and a trip each list, and Undo puts them back.
