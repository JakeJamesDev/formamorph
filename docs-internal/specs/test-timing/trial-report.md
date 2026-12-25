# Test Timing: Trial Report

Tickets: [06, existing tests](issues/06-trial-existing-tests.md) and [07, new tests](issues/07-trial-new-tests-and-report.md). The trial's design and its rulings are in the [spec](spec.md).

## Results

The passes over 90 existing files ran on the main PC on 2026-12-23, one file at a time, from 20:27 to 21:09. [New test files](#real-use-new-test-files) were timed from that night to 2026-12-24.

| Question | Result | Pass mark | Verdict |
|---|---|---|---|
| Are the planted slow tests caught? | 3 of 3, two of them on a second try | All of them | Met |
| Do the two passes agree? | 86 of 90 files, 95.6% | At least 95% | Met, by one file |
| Are the flags useful? | 22 of 39 flagged files, 56% | At least half | Met overall. Failed for component (29%) and screen (25%), so their [limits changed](#what-changed-after-the-trial). |
| Is it worth the wait? | 22.9 and 19.6 minutes a pass; 1.7 s for a typical existing file; 1.2 to 3.7 s for a new file's stamped run | The user decides | Open |

Real use has no pass mark. **Of 13 new test files, only 4 had their expectation written before any run.** All 4 met it: three logic files and one component file.

**Words used**

- **Stamped:** the file is fine, and the command recorded that. **Over:** a part of it passed its limit three times. **Not settled:** the machine was too busy to say.
- **Met:** the new file passed its limit with the expectation that the command first recorded. **Corrected:** a session changed that expectation.
- **Kind:** the type of work a test file does. It sets the limits: logic, script, scan, component or screen.
- **Startup:** the time to load a test file, before its first test runs.
- **Miss:** the entry the command opens for a new slow test, which then needs a cause.

**What stands out**

- **The useful flags are in the script, scan and logic files.** Component and screen flags are mostly startup times that a test author cannot change.
- **All 7 `GameViewer` files in the trial are over on startup, in both passes.** Under the trial's limits, a new one like them would open a miss at once, whatever its author does.
- **A busy machine stops the command from settling.** It caused 3 of the 4 disagreements, two stopped attempts and two reruns of planted tests.
- **One line fixes six of the flagged files, or part of each.** They run in jsdom and do not need it.

## Real use: new test files

A file counts only when its expectation was written before any run of it, a plain Vitest run included. The record cannot show an earlier plain run, so the session transcripts were read. That check looked for commands that name the file, so a folder run would not show.

Times are for one test: the first test in the file, and the slowest later test.

| Kind | Expected, first / later | Limit, first / later |
|---|---|---|
| logic | 4 / 1 ms | 60 / 30 ms |
| component | 150 / 25 ms | 700 / 300 ms |

| Group | Files | Result |
|---|---|---|
| Expectation before any run | 4 | 4 met |
| A plain run came first | 4 | 2 met, 1 met only on a later run, 1 corrected |
| Never used the command | 5 | No expectation |

**This is the main finding: only 4 of 13 files followed the rule.** It is evidence for the hook in [ticket 08](issues/08-refuse-an-untimed-first-run.md).

### Expectation before any run

This is the sample for part 4 of the trial. It holds four landings, so the three that the ticket needs are there.

| File (landing) | Expected | First green result | Outcome |
|---|---|---|---|
| `scripts/specListDecision.test.mjs` (`ef408ec4c`) | logic | 8.7 and 1.5 ms, CPU 99% | Met |
| `src/lib/logoGradient.test.ts` (`c7aa183ca`) | logic | 1.2 and 0.9 ms, CPU 15% | Met |
| `scripts/keptProtectionSandboxes.test.mjs` (`c7c16a2be`) | logic | 7.4 and 5.0 ms, CPU 21% | Met |
| `src/components/IntroSequence.test.tsx` (`4caab3983`) | component | 357 and 7.7 ms, CPU 9% | Met |

No file was corrected, so none shows a direction of error.

**Limits of this sample:**

- It has three logic files and one component file.
- It says nothing about new script, scan or screen tests.
- All four are easy files that met their limit. They do not show that an expectation catches a slow new test. Only the [planted faults](#planted-slow-tests) show that.

### A plain run came first

These results are not in the headline count.

| File (landing) | Plain run | Through the command | Outcome |
|---|---|---|---|
| `src/lib/placeholderScriptUses.test.ts` (`5450a4f9d`) | Green | logic: 4.4 and 1.0 ms, CPU 60% | Met |
| `src/lib/testBench/rules.scriptUses.test.ts` (`5450a4f9d`) | Green | logic: 17.7 and 15.4 ms, CPU 42% | Met |
| `electron/downloadLoad.test.mjs` (`40e80accb`) | Green, first test 2,224 ms | logic: not settled at 874 ms, later 1.4 and 0.7 ms | Met only on a later run |
| `src/lib/aiSetup/loadModelByHand.test.tsx` (`40e80accb`) | Red | logic: 315 ms against 60. Component: 366 and 4.4 ms. | Corrected, upward |

- **The correction,** on 2026-12-24: logic → component. "It renders a hook with renderHook, so it needs the DOM; the first test pays the jsdom start cost." The spec session made it.
- **`downloadLoad`:** the first run through the command used jsdom, at CPU 98–100%. Its writer then added `// @vitest-environment node`. The later run used Node, at CPU 21%. Which change caused the drop is not isolated.
- **Both "not settled" files** (`downloadLoad` and `loadModelByHand`, CPU 97–100%) stayed unstamped until the spec session ran them again, about 2.5 hours later.
- **Met does not mean close.** The slowest later test in `rules.scriptUses` took 15 times its expected 1 ms, under a limit of 30 ms.
- **Not from numbered tickets:** `ef408ec4c` and `40e80accb`. The spec session told the user that it counts them, and the user did not object.

### Never used the command

These new test files landed after ticket 06 and have no entry in the timing record.

| File | Landing |
|---|---|
| `src/lib/keptTargets.test.ts` | `b1bc158bc` |
| `src/lib/droneSkills.test.ts` | `6d18289d5` |
| `src/lib/chipFields.test.ts` | `511f78487` |
| `src/views/WorldEditor.blueprintExport.test.tsx` | `d7c2cec53` |
| `src/components/game/viewedGates.pictures.test.tsx` | `e5f44aeb4` |

It was not checked which of those sessions were asked to use the command.

## Planted slow tests

They ran in a private clone with its own timing record.

| Planted fault | Verdict | Measured | Limit | CPU |
|---|---|---|---|---|
| 2 s delay in an arithmetic test, new file | over, miss opened | 2,001 ms | 60 ms | 30–34% |
| 2 s once-per-file setup, new file | over, miss opened | 2,001 ms | 60 ms | 38–42% |
| 2 s case added to an old file | over, miss opened | 2,000 ms | 30 ms | 24–53% |
| None: a healthy new file | stamped | 1 ms | 60 ms | 38% |

The setup and the old-file case were first "not settled", because other work held the CPU at 65–94%. Both were over when they ran again later. The planted files are deleted, and the shared timing record never held them.

## Agreement

86 of 90 files got the same word in both passes: 51 stamped and 35 over.

| File | Pass 1 | Pass 2 | Cause |
|---|---|---|---|
| `scripts/runTests.test.mjs` | not settled | over | Load: CPU 67–84% in pass 1 |
| `scripts/selectionReplay.test.mjs` | not settled | over | Load: CPU 87–90% in pass 1 |
| `scripts/shipBundledWorlds.test.ts` | not settled | over | Load: CPU 83–87% in pass 1 |
| `src/views/WorldEditor.itemsTab.test.tsx` | over | stamped | Startup sits on its limit: 3,426 and 3,354 ms against 3,400 |

No file was "not settled" in both passes, so every such file also has a flag and an ending.

Nine files were over in both passes, but for different parts. They count as agreement, because the mark compares the printed word:

- **Startup alone in pass 1, startup and tests in pass 2:** `validateReleaseSummary`, `GamePanels.inventory`, `GamePanels.inventoryHere`, `GamePanels.itemEdit`, `GameViewer.onCallItems`, `GameViewer.scriptInventory`
- **Startup and tests in pass 1, startup alone in pass 2:** `GameViewer.itemEdit`, `GameViewer.itemSeed`
- **Startup dropped out in pass 2:** `narrowedRerun`

**Stopped attempts.** Pass 1 stopped itself twice before the counted run, under the busy-machine rule. None of these results count.

| Attempt | Runs | CPU | Not settled |
|---|---|---|---|
| 19:40 | 26 | 77–92% | 8 of 10 files |
| 19:55 | 26 | 23–95%, 83% or more after the first 4 runs | 7 of 10 files |

The rules say that the passes do not wait for a quiet machine. After the second stop, the user chose to wait for one. The counted run then started after 3 quiet minutes. So these passes show the command on a mostly quiet machine, not on a busy one.

## Usefulness of the flags

| Kind | Files | Flagged | Could be faster | Slow for a named reason | Nothing to learn | Useful |
|---|---|---|---|---|---|---|
| logic | 49 | 10 | 3 | 2 | 5 | 50% |
| script | 11 | 11 | 3 | 7 | 1 | 91% |
| scan | 4 | 3 | 3 | 0 | 0 | 100% |
| component | 16 | 7 | 2 | 0 | 5 | **29%** |
| screen | 10 | 8 | 0 | 2 | 6 | **25%** |
| **All** | **90** | **39** | **11** | **11** | **17** | **56%** |

| Flagged for | Files | Useful |
|---|---|---|
| Tests or setup, in at least one pass | 35 | 20, 57% |
| Startup alone, in every pass that flagged it | 4 | 2, 50% |

12 files were flagged on startup alone in at least one pass. For 3 of them, 25%, the startup had a cause worth fixing.

**How a file with two flags is counted.** A file takes the ending of its most useful flag. This rule was set after the passes, because the earlier rules did not cover it.

**Close calls.** Five endings could go the other way. The mark is met in every case: the share is 51% at the lowest and 64% at the highest.

| File | Ending here | Why it could change |
|---|---|---|
| `GameViewer.inventoryPass`, `GameViewer.emberwatchItems` | Named reason | They stay over on startup for no useful reason |
| `GameViewer.itemRedo` | Nothing to learn | Its slowest test makes 2 edits and 4 undos, and opens the popup many times |
| `ItemIconField` | Nothing to learn | An amount of 3, for its 3 openings of the icon grid, would remove the flag |
| `slowTestHistory` | Nothing to learn | Without its 80 ms waits on purpose, it is under the limit |

A reviewer argued for the last three. They are not in the count.

### Could be faster, with the cause

Each cause was tested by a temporary edit in the clone. Nothing was changed in the repo.

| File | Cause | Measured in the clone |
|---|---|---|
| `scripts/buildWiki.test.mjs` | Runs in jsdom, not needed | First test 402 → 2 ms |
| `scripts/keptProtection.test.mjs` | Same | First test 413 → 2 ms |
| `scripts/recentChangesSlice.test.mjs` | Same | First test 406 → 2 ms |
| `scripts/changelogFormat.test.mjs` | Same | First test 411 → 1 ms, startup 551 → 160 ms |
| `scripts/testLedger.test.mjs` | Same, for the first test and startup. A second test stays over, at 465 ms: it uses real git. | First listed test 410 → 8 ms, startup 620 → 213 ms |
| `scripts/noPersonalPaths.test.mjs` | A slow `git grep` pattern, and jsdom | Slowest test 1,218 → 315 ms |
| `scripts/buildDecision.test.mjs` | Six tests each read and match every bundled source file again | Six tests of about 2.8 s → one of 2.2 s and the rest under 0.2 s |
| `scripts/testSelection.test.mjs` | One test compiles each glob again for every file | That test: 5.0 s in the pass, under 0.9 s after. Others stay over the limit. |
| `scripts/validateReleaseSummary.test.mjs` | Loads the app's update service for one web address. A fix must keep the check of that address, for example in a small module of its own. | Startup 467 ms in the pass, 162 ms after |
| `src/components/game/useInventoryPanel.actionList.test.tsx` | The test helper loads all three game panels, and this file shows none | Startup 3,761 → 2,593 ms |
| `src/lib/gameActions/saveActions.itemInstances.test.tsx` | Same | Startup 3,629 → 2,449 ms |

The clone starts files about 15% slower than the worktree, so compare each pair only with itself.

**Why jsdom costs a first test 320–410 ms.** `src/test/setup.ts` loads two app modules after each jsdom test, and the first test pays for the load. With that step off, the first test of `buildWiki` took 2 ms. At the time of the trial, every `.test.mjs` file ran in jsdom unless its first line said `// @vitest-environment node`. Since `431d28c67`, they run in Node by default.

### Slow for a named reason

The process counts leave out the runner's own worker.

| File | Reason |
|---|---|
| `scripts/affectedTests.test.mjs` | 15 tests start 93 git, 23 node and 19 Vitest processes |
| `scripts/narrowedRerun.test.mjs` | 43 tests start 431 git, 61 node and 9 Vitest processes |
| `scripts/runTests.test.mjs` | 16 tests start 25 Vitest, 9 node and 7 git processes |
| `scripts/selectionReplay.test.mjs` | 57 tests start 262 git, 30 node and 28 Vitest processes, and 2 npm installs |
| `scripts/slowTestReporter.test.mjs` | Each of the 4 slow tests runs Vitest once; 24 git processes |
| `scripts/gateNote.test.mjs` | The lint tests start 26 git and 8 node processes, which run real lint gates |
| `scripts/bundledRevisions.test.ts` | 20 git processes, which read whole world files from history |
| `scripts/shipBundledWorlds.test.ts` | Reads a 62 MB world several times and starts a Vite server |
| `src/lib/statCodeTurn.inventoryChain.test.ts` | One test makes 100 sandbox runs on purpose, to reach a cap: 3.0 s. The sandbox takes 2.8 s of it. |
| `src/views/GameViewer.inventoryPass.test.tsx` | The slow test plays 6 turns. An ordinary test here plays 1. |
| `src/views/GameViewer.emberwatchItems.test.tsx` | Plays the 54 MB Emberwatch world; the slowest test plays the opening twice |

### Nothing to learn

| Files | What the flag was |
|---|---|
| `GameViewer.itemEdit`, `itemRedo`, `itemSeed`, `onCallItems`, `scriptInventory` | Startup of 4.7–5.5 s against 3.4 s. Every `GameViewer` file in the trial loads the same 2,177 modules. Without the World Editor and Settings, startup fell only about 10% and stayed over. |
| The same files, tests | `itemRedo`: three tests over in both passes, the slowest 2,036 and 1,308 ms against 1,300. The others: tests 9 to 194 ms over, in one pass only. |
| `WorldEditor.itemsTab` | Startup 26 ms over, in one pass |
| `GamePanels.inventory`, `inventoryHere`, `itemEdit` | Startup of 3.0–3.6 s against 2.5 s. They load 1,160 modules, against a median of about 950 for the component files, and they need them. Each also had a test 16 to 84 ms over, in pass 2 only. |
| `PlacementsSection.startingItems` | Startup 0.1 to 0.2 s over, from three editor tabs that it does test |
| `ItemIconField` | One test at 416 and 293 ms against 200; it opens the icon grid three times |
| `scripts/captureScenes.test.ts` | Five tests of 193–294 ms, against 30 and 60. They read worlds of up to 54 MB from disk. The kind "logic" was wrong: as a scan, with a limit of 400 ms, none is over. |
| `settle` | One test at 35 ms against 30, in both passes |
| `statCodeTurn.itemCause`, `itemPurchase`, `itemScripts` | A few ms to 25 ms over. The first test also loads the script sandbox. |
| `scripts/slowTestHistory.test.mjs` | Three tests at 161–191 ms against 150. They wait 80 ms on purpose. |

## Time of one pass

| | Pass 1 | Pass 2 |
|---|---|---|
| Whole pass | 22.9 min | 19.6 min |
| First runs | 8.9 min | 7.6 min |
| Repeats | 13.8 min | 11.8 min |
| Runs in total | 168 | 169 |
| Median CPU | 23% | 18% |
| Files run once | 51 | 50 |

- The spec expected about 10 minutes. The first runs alone take 8 to 9; the repeats more than double that.
- The other 0.2 minutes of each pass is the time between files.
- A file that is fine takes 1.7 s (median). A slow file runs three times.
- Six script and scan files take 8.6 of the 19.6 minutes in pass 2. The slowest takes almost 2 minutes.

## What the marks say to do next

- **Planted slow tests and agreement:** met.
- **Useful flags:** met overall. The failed kinds, component and screen, got [new limits](#what-changed-after-the-trial), replayed on the check group first.
- **Worth the wait:** the user decides.
- **Real use:** changes no limit.

**This trial's view: go on with tickets 08 to 13.** The planted faults show that the command catches a slow test. Real use shows that sessions do not reliably use it first, and ticket 08 addresses that.

Its hook acts only on a shell command that names the file. A file that only a folder run or a gate runs still gets through, and the gate lists it.

## What changed after the trial

The user approved new limits for component and screen on 2026-12-23. The results above keep the limits that the trial used.

| Kind | Limit, later / first test | Startup limit | Load limit for one file |
|---|---|---|---|
| component | 200 / 600 → 300 / 700 ms | 2,500 ms → none | none → 500 ms |
| screen | 800 / 1,300 → 1,000 / 1,600 ms | 3,400 ms → none | none → 500 ms |

**Why.** Most of these flags were total startup, and a test author cannot make the app load faster. A slow top-level wait still has to be caught, so the new limit looks at one file at a time and leaves out its imports.

**Checked on files that the trial did not use.** 59 component and screen files, 29 of them from the check group, ran alone in 13 minutes.

| Limits | Files flagged |
|---|---|
| The trial's | 26 of 59 |
| The new ones | 6 of 59 |

- From reading those 6 files, 5 flags are useful and 1 is ordinary work. The files were not profiled.
- The slowest load of one file was 219 ms.
- The rest of the check group was not run, because the limits of its kinds did not change.

**Checked with planted faults.** A 2 s top-level wait is over in a component test (2,014 ms) and in a helper that a screen test imports (2,000 ms). The command names the right file both times.

**On the trial's own files,** the new limits flag 28 files instead of 39, and 20 of those flags are useful (71%). Two useful flags are lost: `useInventoryPanel.actionList` and `saveActions.itemInstances`. Only their total startup was slow.

**Component and screen after the change.** Of their 4 remaining flags on those files, 2 are useful, 50%. That comes from subtracting the logic, script and scan flags from the totals above. It is too few files to judge either kind.

## Rules, written before pass 1

**Pass marks**

| Question | Pass mark | If it fails |
|---|---|---|
| Are the planted slow tests caught? | All of them | Fix the command first |
| Do the two passes agree? | At least 95% of files | Change how time is measured |
| Are the flags useful? | At least half are not "nothing to learn" | Change the limits of the kinds that fail |
| Is it worth the wait? | The user decides from the measured time | Keep step 1 and stop |

**Agreement.** Two passes agree on a file when both print the same word: `stamped`, `over`, `slower`, `not settled` or `no verdict`. Every other pair counts against the mark, whatever its cause.

**Flag.** A file is flagged when at least one pass says `over` or `slower`. The one-half mark counts every flag, those on startup alone included. A file that is only `not settled` is listed apart and gets no ending.

**Endings**

| Ending | What it needs |
|---|---|
| Could be faster, with the cause | A profile, or a small measured experiment in a clone. Reading alone is not enough. |
| Slow for a named reason | Work that can be counted or profiled, and that is clearly more than an ordinary test of the kind does |
| Nothing to learn | Everything else: ordinary work just over a limit, or a flag that a truer kind removes |

A flag that a truer amount removes can be "slow for a named reason", with the count as evidence.

**Busy machine.** The passes do not wait for a quiet machine and add no reruns. If more than half of the first 10 files run at 60% CPU or more, the trial stops and asks the user.

## Kinds, written before pass 1

Each kind is the dearest work that the file's tests do on purpose. Every file has amount 1 and no stated wait. A `git` listing that feeds a scan is part of the scan.

| Kind | Files |
|---|---|
| logic | 49 |
| script | 11 |
| scan | 4 |
| component | 16 |
| screen | 10 |

In 8 files the kind differs from the kind of the folder:

| File | Folder | Named | Why |
|---|---|---|---|
| `scripts/buildWiki.test.mjs` | script | logic | builds page text from strings |
| `scripts/bundledWorldHashes.test.ts` | script | logic | hashes one text in memory |
| `scripts/captureScenes.test.ts` | script | logic | migrates worlds and looks up scenes in memory |
| `scripts/changelogFormat.test.mjs` | scan | script | three tests start a node process |
| `scripts/ciWorkflow.test.mjs` | script | scan | reads repo files and checks their text |
| `scripts/keptProtection.test.mjs` | script | logic | compares coverage objects |
| `scripts/recentChangesSlice.test.mjs` | scan | logic | cuts changelog text; one test reads the real file |
| `scripts/shipBundledWorlds.test.ts` | script | logic | converts one world in memory |

<details><summary>All 90 files by kind</summary>

**logic**

- `scripts/buildWiki.test.mjs`
- `scripts/bundledWorldHashes.test.ts`
- `scripts/captureScenes.test.ts`
- `scripts/keptProtection.test.mjs`
- `scripts/recentChangesSlice.test.mjs`
- `scripts/shipBundledWorlds.test.ts`
- `src/lib/codeCards.worldItems.test.ts`
- `src/lib/codeItemUses.test.ts`
- `src/lib/currencyItems.test.ts`
- `src/lib/emberwatchItemPlay.test.ts`
- `src/lib/formaquestion/helpSession.openItem.test.ts`
- `src/lib/inventory/consume.test.ts`
- `src/lib/inventory/describe.test.ts`
- `src/lib/inventory/edit.test.ts`
- `src/lib/inventory/effects.test.ts`
- `src/lib/inventory/events.test.ts`
- `src/lib/inventory/fixedCopy.test.ts`
- `src/lib/inventory/inventory.test.ts`
- `src/lib/inventory/pass.buy.test.ts`
- `src/lib/inventory/pass.guard.test.ts`
- `src/lib/inventory/pass.owners.test.ts`
- `src/lib/inventory/pass.test.ts`
- `src/lib/inventory/reveal.test.ts`
- `src/lib/inventory/settle.bodies.test.ts`
- `src/lib/inventory/settle.effects.test.ts`
- `src/lib/inventory/settle.heldRows.test.ts`
- `src/lib/inventory/settle.playedRows.test.ts`
- `src/lib/inventory/settle.test.ts`
- `src/lib/inventory/settle.traitRows.test.ts`
- `src/lib/inventory/slotRule.test.ts`
- `src/lib/inventory/startingInstances.slot.test.ts`
- `src/lib/inventory/state.test.ts`
- `src/lib/inventory/unidentified.test.ts`
- `src/lib/inventoryContext.slots.test.ts`
- `src/lib/inventoryContext.test.ts`
- `src/lib/itemGroupTree.test.ts`
- `src/lib/itemIcons.test.ts`
- `src/lib/itemInstanceKeys.test.ts`
- `src/lib/items.test.ts`
- `src/lib/placeholderHomes.items.test.ts`
- `src/lib/statCodeAnalysis.itemScript.test.ts`
- `src/lib/statCodeExecutor.items.test.ts`
- `src/lib/statCodeRename.items.test.ts`
- `src/lib/statCodeTurn.inventoryChain.test.ts`
- `src/lib/statCodeTurn.itemCause.test.ts`
- `src/lib/statCodeTurn.itemPurchase.test.ts`
- `src/lib/statCodeTurn.itemScripts.test.ts`
- `src/lib/traitGates.item.test.ts`
- `src/lib/turnPipeline/itemPick.test.ts`

**script**

- `scripts/affectedTests.test.mjs`
- `scripts/bundledRevisions.test.ts`
- `scripts/changelogFormat.test.mjs`
- `scripts/gateNote.test.mjs`
- `scripts/narrowedRerun.test.mjs`
- `scripts/runTests.test.mjs`
- `scripts/selectionReplay.test.mjs`
- `scripts/slowTestHistory.test.mjs`
- `scripts/slowTestReporter.test.mjs`
- `scripts/testLedger.test.mjs`
- `scripts/validateReleaseSummary.test.mjs`

**scan**

- `scripts/buildDecision.test.mjs`
- `scripts/ciWorkflow.test.mjs`
- `scripts/noPersonalPaths.test.mjs`
- `scripts/testSelection.test.mjs`

**component**

- `src/components/editor/RequirementRowsField.item.test.tsx`
- `src/components/game/GamePanels.inventory.test.tsx`
- `src/components/game/GamePanels.inventoryHere.test.tsx`
- `src/components/game/GamePanels.itemEdit.test.tsx`
- `src/components/game/InventoryTab.equipped.test.tsx`
- `src/components/game/InventoryTab.icons.test.tsx`
- `src/components/game/InventoryTab.itemPopup.test.tsx`
- `src/components/game/useInventoryPanel.actionList.test.tsx`
- `src/lib/gameActions/saveActions.itemInstances.test.tsx`
- `src/managers/EntityFields.itemLayered.test.tsx`
- `src/managers/ItemIconField.test.tsx`
- `src/managers/ItemModifiersField.test.tsx`
- `src/managers/ItemRequirementsField.test.tsx`
- `src/managers/PlacementsSection.startingItems.test.tsx`
- `src/managers/itemsTab.codeUseReveal.test.tsx`
- `src/managers/useWorldItemsAdapter.test.tsx`

**screen**

- `src/views/GameViewer.emberwatchItems.test.tsx`
- `src/views/GameViewer.inventoryPass.test.tsx`
- `src/views/GameViewer.itemEdit.test.tsx`
- `src/views/GameViewer.itemRedo.test.tsx`
- `src/views/GameViewer.itemSeed.test.tsx`
- `src/views/GameViewer.onCallItems.test.tsx`
- `src/views/GameViewer.scriptInventory.test.tsx`
- `src/views/WorldEditor.itemNames.test.tsx`
- `src/views/WorldEditor.itemsTab.test.tsx`
- `src/views/WorldEditor.optimizeItems.test.tsx`

</details>
