# 03: World Doctor Reports a Trait Out of Reach

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec fixes the test and the texts, and each case has a named test row.

**What to build:** World Doctor reports a Condition on a trait or a trait group that its reader can never have, as it does for a stat (Q7, D7, D8, D9, D10; spec, World Doctor).

This ticket owns the "can read" test. It answers, for one Condition and one reader, whether the reader can read the target. Tickets 04 and 05 call it on the world before and after a move.

- [x] The rules for a missing target take their Gates from the module. The findings they give today stay, linked stats and Layered Images included. Evidence: `rules.ts` takes loose Gates and Layered Image Gates from `worldGates`. The missing-target tests in `rules.test.ts` and `rules.layered.test.ts` pass.
- [x] Each Gate in the shared world gives the report for a trait out of reach, one row per Gate. A trait's Gate that a present rule already reports gives no second finding. Evidence: `rules.reach.test.ts`, "a trait out of reach, in every Gate".
- [x] A trait's Gate also reports a Not Condition, and one dead Requirement beside a good one. Evidence: The same block, the Not and dead Requirement rows.
- [x] A group with no trait in it is out of reach. Evidence: "reports a world group with no trait in it".
- [x] One row each gives no report: a Link brings the trait, an entity reads a world trait, one possible Skill user holds it, a playable entity holds it for a Condition on "You", and a Blueprint's Gate that no entity links. Evidence: "who reads a Condition" and "a Blueprint's Gate".
- [x] A linked Blueprint's Gate is judged for each entity that links it, and a Layered Image's for each entity that uses it. Evidence: "a Blueprint's Gate" and "a Layered Image".
- [x] The texts are the approved ones in the spec, in every UI language. A target that the world no longer has keeps its present text. Evidence: "the report text"; the four `editor.json` files.
- [x] One broken Condition gives one finding. Evidence: "gives one finding per broken Condition", and the three "named Condition once" rows.
- [x] The Landed section lists each finding that changed in the bundled worlds, with its reason. The review of the spec expects no new report there. Evidence: Listed below.
- [x] Docs: the Test Bench page. One changelog fragment. Evidence: `docs/Test-Bench.md`; `docs-internal/changelog.d/gate-list-03.md`.

For you: make a Skill require a trait that only an entity without that Skill has. Read the World Doctor text.

## Landed

`src/lib/canRead.ts` owns the "can read" test. `worldReach(world)` returns `canRead`, `skillUsers`, `readersOf` and `outOfReach`.

**Bundled worlds:** no finding changed. All 8 worlds give the same list before and after.

**Changes beyond the ticket's words:**

- A Skill's stat Condition is now judged on its users (D9a). New stat findings can appear.
- On a Layered Image, a "You" Condition gives one finding with the "its owner" text. The playable characters read it, so no entity that uses the image is named.
- Two older tests in `rules.test.ts` changed. One fixture group gained a trait. One override case now also expects a report, because its new Requirement is out of reach.

**Not verified:**

- World Doctor was not opened in the app. The tests read its findings.
- The percent warning still counts every owner as a Skill user. This ticket does not list that rule.
- No script write that grants a Skill was found.

**For you:**

- make a Skill require a trait that only an entity without that Skill has. Read the World Doctor text.
