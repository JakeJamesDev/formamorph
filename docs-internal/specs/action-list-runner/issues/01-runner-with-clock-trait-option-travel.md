# 01: The Action List Runner With Clock, Trait, Option and Travel

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: the Runner owns the busy count across async runs, two list writes in one tick, and its end at unmount (Q2, Q6, lifetime).

**What to build:** the **Action List Runner** exists, and four kinds enter through it: the clock edit, the trait switch, the Option change and travel. Undo of the newest entry goes through it too. Players see no change: those controls already refuse on a past page.

The Runner's interface is act, undo, busy, the unlisted run, and dispose (spec, Implementation Decisions). It runs one guard (Q4), reverses the newest single entry, takes the snapshot in the same tick as the call, lands through the kind's handler, and adds the entry at once (Q6). The list stays in GameplayContext; the port's setter takes an updater (Q2). One Runner lives per mounted view, and dispose ends it. The view subscribes to busy. The pure list module stays the Runner's internal seam (Q8).

The four handlers follow the spec's differences table. Undo extras and act-only extras exist on the handler contract; this ticket's kinds use none.

- [ ] The clock, trait, Option and travel handlers and undo enter through the Runner; the view's copies of the protocol for these four are gone.
- [ ] Module tests with a recording port cover, per kind: the guard's three refusals, reverse on the newest single entry, snapshot before land, add after land, and an unlanded action listing nothing.
- [ ] Module tests show the entry joins at once and busy holds until its runs finish, with a second act and an undo refused meanwhile.
- [ ] A module test shows two acts in one tick both list.
- [ ] A module test shows a late run after dispose changes neither busy nor the list.
- [ ] Protocol-only cases for these four kinds move from the mounted files to the Runner's tests. One mounted test per kind stays, and every mounted case that proves what restore brings back stays (Q7).
- [ ] The view's other kinds (stat, item edit, inventory, persona) and the re-land still work as before.
