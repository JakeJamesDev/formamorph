# 03: World Doctor Reports a Trait Out of Reach

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec fixes the test and the texts, and each case has a named test row.

**What to build:** World Doctor reports a Condition on a trait or a trait group that its reader can never have, as it does for a stat (Q7, D7, D8, D9, D10; spec, World Doctor).

This ticket owns the "can read" test. It answers, for one Condition and one reader, whether the reader can read the target. Tickets 04 and 05 call it on the world before and after a move.

- [ ] The rules for a missing target take their Gates from the module. The findings they give today stay, linked stats and Layered Images included.
- [ ] Each Gate in the shared world gives the report for a trait out of reach, one row per Gate. A trait's Gate that a present rule already reports gives no second finding.
- [ ] A trait's Gate also reports a Not Condition, and one dead Requirement beside a good one.
- [ ] A group with no trait in it is out of reach.
- [ ] One row each gives no report: a Link brings the trait, an entity reads a world trait, one possible Skill user holds it, a playable entity holds it for a Condition on "You", and a Blueprint's Gate that no entity links.
- [ ] A linked Blueprint's Gate is judged for each entity that links it, and a Layered Image's for each entity that uses it.
- [ ] The texts are the approved ones in the spec, in every UI language. A target that the world no longer has keeps its present text.
- [ ] One broken Condition gives one finding.
- [ ] The Landed section lists each finding that changed in the bundled worlds, with its reason. The review of the spec expects no new report there.
- [ ] Docs: the Test Bench page. One changelog fragment.

For you: make a Skill require a trait that only an entity without that Skill has. Read the World Doctor text.
