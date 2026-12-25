# 03: Skills List Follows the Viewed Turn

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. It repeats the move of ticket 02 for one more reader, and the case table checks the result.

**What to build:** On a past page, the Skills list shows what each holder could use on that turn, with that turn's reasons. It agrees with the Traits tab.

The list takes the trait world, the switched-off stats and the names from Viewed Gates. It still puts together its own play: cooldowns, grants, holders and who is present. The player's list and a character's list both move.

This is the last reader of the old past-page build of the stat gates, so that build is deleted here. No pass-through stays behind.

- [x] The Skills list joins the case table as a reader, for each case where a Skill can show the answer. — Reader `the Skills list` in `viewedGates.pictures.test.tsx` runs every table case.
- [x] A Skill whose Condition reads another character's trait follows whether that character was on at that turn, in both directions. — Table cases `a trait of a character on then, off now` and the reverse.
- [x] A Skill that reads a gated stat of a met character or a library character follows that turn's stat gates. — Table cases `a gated stat of a library character` and `met in play`.
- [x] A reason line that names a character who is off today shows the resolved name. The case uses a name that holds a placeholder. — `names a character off today by a name that holds a placeholder`.
- [x] Cooldowns, grants, holders and presence on a past page show the same as before. — `reads a past page’s own cooldowns`; the D8 test lists a granted Skill of an off holder. Holders and presence keep their inputs.
- [x] The latest page shows the same Skills and reasons as before. — Latest-page answer of every table case; `GamePanels.skills.test.tsx` passes unchanged.
- [x] The old past-page build of the stat gates is gone, with its shortcut. Nothing outside Viewed Gates builds a past page's gate input, trait world or switched-off stats. — `useViewedStatGatesOff` deleted; no reference left. `useModifierBreakdowns` keeps its name-lookup world (spec: ticket choice).
- [x] The panel render guard shows no higher count. The gate evaluation guard shows one evaluation for a past page with all readers mounted. — `GameViewer.panelRenders.test.tsx` 6/6; `gateMemo.readers.test.tsx` past page: 1 evaluation.
- [x] A changelog fragment covers the Skills list. It folds into the effort's entry when that entry is still unreleased. — `docs-internal/changelog.d/viewed-gates-03.md`. A fragment always lands as its own entry, under the same In Game group.
- [x] A character who is listed on the page but was off at that turn: a Condition on their own Skill reads them, and a Skill of the player or of another character that reads them is blocked (D8). — `lets a character who was off then read their own trait` and `with no traits`.
- [x] On a past page, a trait lock line and a Skill's reason line name a character who was off at that turn but is on today, and the row stays locked. One who is off on both reads "a missing entity" (D12). — `only as far as today does` (both ways) and `on a playing-as lock line`.

For you: page back to a turn where a Skill was blocked for a reason that no longer holds. The old page still shows the Skill as blocked, with that reason.

## Landed

**Not verified**

- Nothing is unticked. The render guard failed once of 6 on its first run and passed on two reruns; that error text was not kept.

**Left as is, from the review**

- The Traits tab and `useSkillRows` each build the listed owners. Ticket 04 was editing `GamePanels.tsx`.
- A character met in play who was off at that turn and is on today reads "a missing entity". No authored Condition can name one.
- The latest page's gate world now holds characters met in play, as the Traits tab has since ticket 02.

**For you**

- Page back to a turn where a Skill was blocked for a reason that no longer holds. The old page still shows the Skill as blocked, with that reason.

