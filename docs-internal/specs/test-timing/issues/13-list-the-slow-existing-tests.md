# 13: List the Slow Existing Tests

Status: done
Blocked by: 10, 12
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it reads stored times and limits and sorts them.
Spec: `docs-internal/specs/test-timing/spec.md` (Q9, Q21)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

The user can see which existing tests are slowest for what they are, in each repo that has joined. One option of the timing command prints the list, worst first. It opens no miss and fixes nothing.

## Acceptance criteria

- [x] Each line shows the test, its time, its kind's limit, how many times over it is, and if the time is solo or from a suite.
- [x] The kind comes from the test's folder when the file has no expectation.
- [x] Tests with a recorded reason are left out, and a count says how many.
- [x] The list can be cut to one repo, one kind or the first few lines.
- [x] A repo with no stored times says so and names the run that would give them.
- [x] The first list of all four repos is in `## Landed`, ten lines for each.

For you: choose from the list what is worth fixing. Each fix is work of its own.

## Landed

`0d4d577` in `~/.claude`: List the Slow Existing Tests. Not pushed.

```powershell
python ~/.claude/hooks/time_test.py D:/Documents/GitHub/formamorph --slow
```

The path picks the repo. `--kind KIND` and `--lines N` cut the list. The code is `hooks/timing_slow.py`.

**Where the times come from**

| Repo | Stored today | The first list below |
|---|---|---|
| formamorph | 139 files solo (record), suite history for almost all others | the command itself |
| FormamorphServer | 1 file solo, no suite times per test | plus each of the 226 files run alone on 2026-12-26 (412 s) |
| StandAndFight | 7 files solo, no suite times | plus the solo sample of ticket 11 |
| hooks | 1 file solo; the suite durations have no solo/suite ratio, so the list does not read them | plus the solo sample of ticket 12 |

No sample went into a repo's record. So the command alone prints less for the last three repos than the lists here.

**Proof, per criterion**

- **Line contents:** `test_a_line_shows_time_limit_times_over_and_source_worst_first` compares whole lines.
- **Kind from the folder:** `test_the_kind_comes_from_the_folder_without_an_expectation` and `test_every_repo_that_joined_gives_each_of_its_folders_a_kind_it_has`.
- **Recorded reasons:** `test_tests_with_a_recorded_reason_are_left_out_and_counted`.
- **Cuts:** `test_the_list_is_cut_to_a_kind_and_to_the_first_lines`. The path cuts to one repo.
- **No stored times:** `test_a_repo_with_no_stored_times_says_so_and_names_the_run`.
- **First lists:** below.
- **Guards:** `verify_timing_slow.py` put back 34 bugs and each failed its test (15 s). The 15 new tests run 113 of 113 lines of `timing_slow.py`.
- **Older guards:** the five other timing `verify_*.py` scripts pass (105 s together).
- **Full hook suite:** 688 tests on 4 workers, no failure (380 s).
- **New module:** `test_timing_slow`, kind `process`, stamped at 2.5 s.
- **By hand:** lines of each list match the stored runs, for example `shippedWorld` (suite median 9,238 ms x 0.557 = 5,145 ms) and `test_rename_that_never_works` (9,339 ms in the sample).

**Choices made here**

- A repo is picked by a path, as `--misses` does.
- A suite reference with fewer than 5 runs still counts, and the line says `suite/N`. With 5 only, 733 formamorph files would have no time.
- Where a folder holds more than one kind, the command knows the files that the samples put in another kind.
- A stated `--wait` that covers a file's excess counts as a recorded reason.

**Known gaps**

- Suite times can be far off. `shippedWorld.test.ts` run alone on 2026-12-26 took 481 ms for the `rampage.json` test, not 5,145 ms. It is still 16x over. Its five suite runs range from 706 to 11,217 ms. `originReport` (3,214 ms alone) and the `eslint.rules` test (2,242 ms alone) hold up.
- A file with no expectation counts as amount 1. A test with several renders or scene starts can look over.
- A test that was removed stays in the suite history, and the list shows it until the history drops it.
- FormamorphServer's `bootSchema.test.js` is red alone (1 of 38 tests, a privacy text date), so it has no time.

**First lists (2026-12-26)**

Ten lines each. `*` = the kind comes from the folder.

### formamorph

10 of 1,110 tests over their limit, worst first.

Times for 2,724 of 2,725 test files: 141 solo, 2,583 suite (scaled to solo). 1 test left out for a recorded reason.

| Over | Time | Limit | Source | Kind | Test |
|---|---|---|---|---|---|
| 171.5x | 5,145 ms | 30 ms | suite | logic* | `shippedWorld.test.ts`: the shipped copy of rampage.json > keeps every id, rule and other field, and changes on... |
| 129.2x | 3,875 ms | 30 ms | suite | logic* | `shippedWorld.test.ts`: the shipped copy of emberwatch.json > keeps every id, rule and other field, and changes... |
| 108.8x | 3,263 ms | 30 ms | suite | logic* | `shippedWorld.test.ts`: the shipped copy of slime.json > keeps every id, rule and other field, and changes only... |
| 101.4x | 3,041 ms | 30 ms | solo | logic | `statCodeTurn.inventoryChain.test.ts`: a loop of item events and switch runs > stays bounded when each run branches, and logs ... |
| 94.9x | 2,847 ms | 30 ms | suite | logic* | `shippedWorld.test.ts`: the shipped copy of sugarscape.json > keeps every id, rule and other field, and changes... |
| 93.6x | 2,809 ms | 30 ms | suite | logic* | `shippedWorld.test.ts`: the shipped copy of drone.json > keeps every id, rule and other field, and changes only... |
| 90.5x | 2,716 ms | 30 ms | suite | logic* | `shippedWorld.test.ts`: the shipped copy of valentines.json > keeps every id, rule and other field, and changes... |
| 87.1x | 2,613 ms | 30 ms | suite | logic* | `shippedWorld.test.ts`: the shipped copy of veilwood.json > keeps every id, rule and other field, and changes o... |
| 77.1x | 2,314 ms | 30 ms | suite | logic* | `originReport.test.ts`: origin report: placement and honesty > reports every Entities, Persona and Stats spelli... |
| 52.7x | 1,581 ms | 30 ms | suite | logic* | `eslint.rules.test.ts`: no-raw-entity-places > valid > a world's location list |

### FormamorphServer

10 of 332 tests over their limit, worst first.

Times for 225 of 226 test files: 225 solo. 0 tests left out for a recorded reason.

| Over | Time | Limit | Source | Kind | Test |
|---|---|---|---|---|---|
| 147.9x | 7,395 ms | 50 ms | solo | server* | `supporterWorldImages.test.js`: a world on the gated route > answers a Sunmeadow-scale world within twice the source si... |
| 46.6x | 2,328 ms | 50 ms | solo | server* | `supporterProcessing.test.js`: the cache lifecycle > never serves a copy made under another processing version |
| 45.7x | 2,287 ms | 50 ms | solo | server* | `supporterProcessing.test.js`: an image layer on the gated route > gives two accounts different seeds and different marks |
| 44.1x | 2,205 ms | 50 ms | solo | server* | `supporterProcessing.test.js`: the cache > drops the old revision's cache when the revision changes, and marks the new... |
| 41.3x | 2,063 ms | 50 ms | solo | server* | `supporterProcessing.test.js`: the cache lifecycle > deletes only the erased account's files when a Supporter is erased |
| 34.3x | 2,400 ms | 70 ms | solo | server* | `supporterProcessing.test.js`: an image layer on the gated route > unscrambles to the source marked for the requesting... |
| 32.1x | 3,214 ms | 100 ms | solo | logic* | `watermark.test.js`: embed and read > reads the exact copy of the smallest layers for any mark |
| 30.1x | 1,504 ms | 50 ms | solo | server* | `supporterProcessing.test.js`: an image layer on the gated route > carries the seed, format version and original size ... |
| 26.6x | 1,328 ms | 50 ms | solo | server* | `hostedAiDrain.test.js`: a player socket that is full > stops the idle clock while the reader is stopped past th... |
| 25.0x | 1,248 ms | 50 ms | solo | server* | `supporterProcessing.test.js`: the staff review content route > marks a held update for the reviewing account and cach... |

### StandAndFight

10 of 10 tests over their limit, worst first.

Times for 105 of 105 test files: 105 solo. 0 tests left out for a recorded reason.

| Over | Time | Limit | Source | Kind | Test |
|---|---|---|---|---|---|
| 3.0x | 151 ms | 50 ms | solo | logic* | `EndlessWavesTest.cs`: EveryNewEnemyEntersOnAFreeEdgeTileMoreThanFiveTilesAwayWhereverThePlayerStands |
| 2.6x | 1,021 ms | 400 ms | solo | scene* | `PlaybackTest.cs`: TheEventsAloneBringThePictureToTheTrueState |
| 2.2x | 886 ms | 400 ms | solo | scene* | `EveryTextTest.cs`: EveryTextOfThePhoneFollowsTheWritingGuideAndFits.EveryTextOfThePhoneFollowsTheWritingGu... |
| 1.7x | 693 ms | 400 ms | solo | scene* | `EveryTextTest.cs`: EveryTextOfThePhoneFollowsTheWritingGuideAndFits.EveryTextOfThePhoneFollowsTheWritingGu... |
| 1.5x | 619 ms | 400 ms | solo | scene* | `HonestButtonsTest.cs`: EveryActionAndWaitTakeOverFromAnyOtherAim.EveryActionAndWaitTakeOverFromAnyOtherAim:0 (0) |
| 1.3x | 507 ms | 400 ms | solo | scene* | `MainMenuTest.cs`: EveryTextFitsItsPlaceAndStandsOutFromWhatLiesBehindIt |
| 1.3x | 63 ms | 50 ms | solo | logic* | `ArchersAndShamansTest.cs`: AShamanWithNoSpellsAwayFromThePlayerMeditatesForThreeTurnsAndGetsAllThreeBack |
| 1.3x | 1,502 ms | 1,200 ms | solo | scene* | `EveryTextTest.cs`: EveryTextFollowsTheWritingGuide |
| 1.2x | 60 ms | 50 ms | solo | logic* | `CharacterTimesTest.cs`: APreviewAndARefusedChoiceKeepTheOldTimes |
| 1.0x | 52 ms | 50 ms | solo | logic* | `LongAttacksTest.cs`: APreviewWhoseTargetWillFallMarksNoLanding |

### .claude

10 of 22 tests over their limit, worst first.

Times for 20 of 21 test files: 20 solo. 1 test left out for a recorded reason.

| Over | Time | Limit | Source | Kind | Test |
|---|---|---|---|---|---|
| 6.2x | 9,339 ms | 1,500 ms | solo | process* | `test_worktree_entry.py`: WorktreeEntryTests.test_rename_that_never_works_shows_gits_error |
| 4.5x | 6,811 ms | 1,500 ms | solo | process* | `test_timing_dotnet.py`: RealRunTests.test_dotnet_times_one_class_of_a_real_project |
| 2.4x | 3,652 ms | 1,500 ms | solo | process* | `test_cross_repo.py`: CrossRepoTests.test_code_ticket_claims_builds_prepares_and_lands_without_the_ticket_file |
| 2.0x | 3,062 ms | 1,500 ms | solo | process* | `test_cross_repo.py`: CrossRepoTests.test_exit_lands_a_code_ticket_whose_prepare_landing_was_refused |
| 2.0x | 2,986 ms | 1,500 ms | solo | process* | `test_memory_lint.py`: GitBudget.test_git_processes_do_not_grow_with_history |
| 1.7x | 2,527 ms | 1,500 ms | solo | process* | `test_time_test.py`: TimeTestTests.test_vitest_names_the_file_that_waits_as_it_loads |
| 1.7x | 2,523 ms | 1,500 ms | solo | process* | `test_guards.py`: GateGuardTests.test_allows_named_test_files_the_review_gates_and_the_override_in_a_tick... |
| 1.5x | 15,250 ms | 10,000 ms | solo | flow* | `test_prepare.py`: PrepareTests.test_three_prepares_run_in_arrival_order |
| 1.5x | 2,287 ms | 1,500 ms | solo | process* | `test_guards.py`: UntimedRunTests.test_refuses_each_way_to_run_a_new_file_and_gives_the_command |
| 1.4x | 14,483 ms | 10,000 ms | solo | flow* | `test_landing.py`: LandingTests.test_a_file_held_before_the_fast_forward_refuses_and_every_edit_is_back |
