# 03: Skills List Follows the Viewed Turn

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. It repeats the move of ticket 02 for one more reader, and the case table checks the result.

**What to build:** On a past page, the Skills list shows what each holder could use on that turn, with that turn's reasons. It agrees with the Traits tab.

The list takes the trait world, the switched-off stats and the names from Viewed Gates. It still puts together its own play: cooldowns, grants, holders and who is present. The player's list and a character's list both move.

This is the last reader of the old past-page build of the stat gates, so that build is deleted here. No pass-through stays behind.

- [ ] The Skills list joins the case table as a reader, for each case where a Skill can show the answer.
- [ ] A Skill whose Condition reads another character's trait follows whether that character was on at that turn, in both directions.
- [ ] A Skill that reads a gated stat of a met character or a library character follows that turn's stat gates.
- [ ] A reason line that names a character who is off today shows the resolved name. The case uses a name that holds a placeholder.
- [ ] Cooldowns, grants, holders and presence on a past page show the same as before.
- [ ] The latest page shows the same Skills and reasons as before.
- [ ] The old past-page build of the stat gates is gone, with its shortcut. Nothing outside Viewed Gates builds a past page's gate input, trait world or switched-off stats.
- [ ] The panel render guard shows no higher count. The gate evaluation guard shows one evaluation for a past page with all readers mounted.
- [ ] A changelog fragment covers the Skills list. It folds into the effort's entry when that entry is still unreleased.

For you: page back to a turn where a Skill was blocked for a reason that no longer holds. The old page still shows the Skill as blocked, with that reason.
