# Backlog

Spec gaps that a close review found and deferred. None of them is player-facing harm: those block the close and become tickets.

Review this list before each release. Fix a line by opening a ticket or a spec for it, then delete the line.

One line per gap, newest last:

`- <YYYY-MM-DD> · <spec slug> · <spec line or ruling> · <the gap, one sentence>`

## Gaps

- 2026-12-01 · app-screens · src/lib/surface/surfaceRegistry.ts:65,71 · BooleanLiteral and ConditionalExpression mutants survive the screen-flag reads (true in place of the check).
- 2026-12-01 · app-screens · src/lib/surface/surfaceRoute.ts:55-57 · StringLiteral and ObjectLiteral mutants survive the screen route rows ("" and {} in place of each row).
- 2026-12-01 · app-screens · src/lib/tutorials.ts:269-276 · StringLiteral, BlockStatement, ConditionalExpression, EqualityOperator and ArrayDeclaration mutants survive the reset-on-input-change guard; only the App-shell tour test covers it.
- 2026-12-01 · app-screens · src/lib/useReadmeVisibility.ts:7,16,26,42-46 · StringLiteral, BlockStatement, CallExpression, ArrowFunction, ConditionalExpression and ArrayDeclaration mutants survive.
- 2026-12-01 · linked-world-content · spec line 209 · The additional dropdown actions the spec left to design were never designed or ticketed.
- 2026-12-01 · linked-world-content · spec line 147 · The exact matching rules and validation gates the spec left open were never settled.
- 2026-12-01 · listing-details-speed · Open for the next iteration · The disabled Changelog switch has no tooltip saying why it is off.
- 2026-12-01 · listing-details-speed · Open for the next iteration · The window-visible timing has no target number to hold it to.
- 2026-12-02 · turn-landing · src/lib/memoryUndo.ts:43-79,117-118,133-134 · ConditionalExpression, StringLiteral, MethodExpression, ObjectLiteral and ArrowFunction mutants survive the module's own tests.
- 2026-12-02 · turn-landing · src/lib/scriptMemory.ts:44-127,157-172,222-226 · 79 mutants survive the module's own tests, the player-wins guards among them; only the mounted and landing tests cover those lines.
- 2026-12-02 · turn-landing · src/lib/scriptPins.ts:21-28 · MethodExpression, ArithmeticOperator, ConditionalExpression, EqualityOperator, UnaryOperator and ArrowFunction mutants survive the pin place and pin index reads.
- 2026-12-02 · turn-landing · src/lib/outputRun.ts:113 · an ArrowFunction mutant survives.
- 2026-12-02 · turn-landing · src/lib/sandboxSnapshot.ts:78 · ConditionalExpression and StringLiteral mutants survive.
- 2026-12-02 · turn-landing · src/lib/scriptPrompts.ts:194 · an ArrowFunction mutant survives.
- 2026-12-02 · one-modifier-row-shape · src/lib/effects.ts:25 · a ConditionalExpression mutant survives the statId type check (true in place of it).
- 2026-12-02 · one-modifier-row-shape · src/lib/modifierBreakdown.ts:141-142 · OptionalChaining, LogicalOperator and ConditionalExpression mutants survive the Body row's checks.
- 2026-12-02 · one-modifier-row-shape · src/lib/modifierSettle.ts:224,235,498,503,535 · ConditionalExpression and BooleanLiteral mutants survive the Effect row reads (true or false in place of each flag or check).
- 2026-12-02 · one-modifier-row-shape · src/lib/optionRowMigration.ts:11,15,19,25,35 · ConditionalExpression and LogicalOperator mutants survive the malformed-input guards.
- 2026-12-02 · one-modifier-row-shape · src/lib/traitRowMigration.ts:31,35 · ConditionalExpression and StringLiteral mutants survive the key rename and the `target` read.
- 2026-12-02 · one-modifier-row-shape · src/lib/worldFormat.ts:191-192 · ConditionalExpression, LogicalOperator, MethodExpression and StringLiteral mutants survive the Option Modifier Rows signal.
- 2026-12-03 · editor-field-help · src/lib/historyField.ts:8 · a StringLiteral mutant survives: "".
- 2026-12-03 · editor-field-help · src/lib/onMap.ts:4-7 · ArrayDeclaration, ObjectLiteral and StringLiteral mutants survive the On Map choice names and lines ([], {}, "").
- 2026-12-03 · app-screens · ticket 14, Found, not fixed · A menu dialog that a screen covered records the closing screen's control as its return target, so closing that dialog drops focus on the page body.
- 2026-12-03 · prepare-speed · spec, Findings for triage · A first test gate run does not select the two worker bundle tests when worker code changes; only a narrowed rerun always runs them.
- 2026-12-03 · prepare-speed · ticket 03, Seen, not fixed · The hooks mutation list `verify_landing.py` stops at its entry `inert needs main ahead of the marker`, whose text is no longer in `ticket_landing.py`, so the later entries do not run.
- 2026-12-04 · view-test-cost · ticket 04, Recommendation · The per-element computed style cache for the test setup is not built; its estimate is about 10 s per median green test gate, and a build measures it again when the gate run log has medians.
- 2026-12-04 · view-test-cost · ticket 02, For you · For a player with every reveal effect off, the turn snapshot can store a cut-off live narration, because the turn end does not wait for the character crawl; the TTS default text and the Test Bench fallback read it.
- 2026-12-04 · view-test-cost · ticket 01, Seen, not fixed · The hooks mutation list `verify_target_branch.py` stops at its entry `claiming session recorded`, which names no line, so the later entries do not run.
- 2026-12-04 · view-test-cost · ticket 02, "Never weaken a test" · `isCapabilityCheck` in `src/test/aiTextFixtures.ts` is true for any request body with no `messages`, so a stray request of that shape no longer fails a request count in the five stubs that use it.
- 2026-12-04 · view-test-cost · ticket 04, "Each saving has two pairs" · The no-wrapper option on `GameViewer` and the no-hidden-check option on `WorldEditor` have one kept pair each; neither is the recommendation.
- 2026-12-04 · translation-setup · "Every date, number and list call that a person reads uses that module" · `src/lib/traitGateLine.ts:12` joins its clauses with a hand-written ", or " and not with the format module's list join.
- 2026-12-04 · translation-setup · src/services/responseError.ts:26-45,99,117 · ArrowFunction, ArrayDeclaration, StringLiteral, ConditionalExpression and LogicalOperator mutants survive the known-code table and its value checks (20 survivors); the English sentence equals the server's, so an English test cannot tell a translation from the fallback.
- 2026-12-04 · translation-setup · src/lib/supporterEndDate.ts:18 · an ObjectLiteral and an ArrowFunction mutant survive the date format options ({} and () => undefined).
- 2026-12-04 · translation-setup · src/lib/inventory/settle.ts:317, src/lib/libraryOrganization/operations.ts:49, src/lib/openingCondition.ts:20, src/lib/saveOrdering.ts:9, src/lib/traitGateLine.ts:5, src/lib/usageReport.ts:16, src/lib/weather.ts:28 · an ArrowFunction mutant survives each format or catalog call (() => undefined), one per line.
- 2026-12-05 · translation-corrections · story 49, "see who accepted each correction and when" · After a correction ships, no route and no screen gives its decider; the export report drops `decidedBy`, so tracing a shipped change needs the database.
- 2026-12-05 · translation-corrections · Testing Decisions, "Mounted client components with the network stubbed" · `src/test/correctionsServer.ts` accepts what the server refuses (a second pending, a duplicate, unchanged text, placeholders, an own vote, confirm on English, the agreement's version and hash, paging, `FLAG_SELF`), so a changed server code or its params turns no client test red.
- 2026-12-05 · translation-corrections · "The plural forms of one key are one string" · Three rules group plural forms: the tooling takes any form suffix, ordinal included; the pick needs a sibling `_other`; the server refuses ordinal form names. They agree on today's catalog only. A lone `_other` key would make the pick send an unknown key, and a first ordinal key would fail the snapshot upload.
- 2026-12-05 · translation-corrections · Q23, the term list · A plural term arrives as `forms`, the client types it as a string, and `StringDetail.tsx:127` and `CorrectionPickDialog.tsx:116` would print `[object Object]`. The term list is empty today.
- 2026-12-05 · translation-corrections · `src/i18n/README.md`, "Pass a value" and the list join rule · The corrections screens put a label key beside a value outside the sentence, and join the terms by hand with ", " and " → ": `StringDetail.tsx:92,127`, `CorrectionPickDialog.tsx:116,120`, `MyCorrections.tsx:54`, `OtherCorrectionsList.tsx:35`, `ReviewDetail.tsx:87,236`, `CorrectionEntryText.tsx:14,26`. A translator cannot move the value.
- 2026-12-05 · translation-corrections · P4, "A handled row stays in its place" · `ReviewQueue.tsx:117` marks a decision by row index, so a decision that lands after a language change marks a row of the new language. Not reachable while English is the only language.
- 2026-12-05 · translation-corrections · project rule on casts · `StringsList.test.tsx:186,237,250,270` use `as never`, and `CorrectionPickHost.test.tsx:27` and `scripts/catalog/draftStep.test.ts:184` cast with no comment.
- 2026-12-05 · translation-corrections · ticket 10, the tooling's copy of the server's text check · `placeholderProblem` lacks the server's 2,000-character cap, so the export can write a text that the server would refuse on a send.
- 2026-12-05 · translation-corrections · Design System, "a selection never moves its choices" · `MyCorrections.tsx:156` inserts the failure row above the list, a blocked-only card in `FlaggedPeople.tsx:99` vanishes on Unblock with no confirm, and the outcome line of `StringDetail.tsx:136` grows when a refusal wraps.
- 2026-12-05 · translation-corrections · src/lib/correctionPick/catalogIndex.ts:23-27,46,52-54,68,79,108-121,134,152-159 · 45 mutants survive the module's own test: Regex mutants on the plural suffix, the placeholder, the tag and the count patterns, and ConditionalExpression, LogicalOperator, StringLiteral and ArrowFunction mutants on the walk, the plural grouping, the size count and the language read. The mounted pick tests cover some of these lines; the module's test does not.
- 2026-12-05 · translation-corrections · src/services/responseError.ts:33-84 · ArrayDeclaration, StringLiteral, ArrowFunction and ObjectLiteral mutants survive on every row of the known-code table (about 170): an emptied `params` list or key path still gives the English sentence, which equals the server's, so no test can tell the catalog sentence from the fallback.
- 2026-12-05 · translation-corrections · src/lib/surface/surfaceLabels.ts:102-103,155-157,164 and src/lib/surface/surfaceRoute.ts:58,60,169-170 · ArrayDeclaration, StringLiteral and ObjectLiteral mutants survive the label and route rows that this effort added for the corrections surfaces ([], "" and {} in place of each row).
- 2026-12-05 · script-landing · Q14, Q15 · On a stat re-roll, item events fired by a replayed run's landed inventory write read the landed weather and the full cast; in the live turn they read the turn's start values. Read from source, not run.
- 2026-12-05 · script-landing · Q26 · The mode record says a replay reads the stop inputs, but the re-roll's replayed output landing checks only the re-roll signal, not the mounted check or the play signal.
- 2026-12-05 · script-landing · Q4 · Six of the eight mode-step flags and the landing's `mode` option drive no branch, so the record can drift from the code.
- 2026-12-05 · script-landing · Q31 · The replay still passes seven values through the view's refs, because the Tool-script source reads them; a read of its own for that source would let the refs go.
- 2026-12-05 · script-landing · Q11 · No test compares a play-built read with the turn-one read at turn one, so the copied render functions can drift.
- 2026-12-05 · script-landing · Q11 · A picked Opening reaches the `opening` global on the Test Bench but not the gates (weather, daypart, Opening Conditions).
- 2026-12-05 · script-landing · Q34 · A World Option that the before box writes still lags in a later live run's text, because the pins read the Options from the render.
- 2026-12-05 · script-landing · Q34 · In one live run with a base, resolved text and a placeholder's value can disagree for a pin banded on a stat, a trait or an entity stat. Untested.
- 2026-12-05 · script-landing · Q34 · Two runs between turns that land before one commit read a base and a text that lag together.
- 2026-12-05 · script-landing · Q38 · `movedVerbs` in src/lib/scriptMemory.ts drops a replayed row verb aimed at a pin the player changed; removing the drop turns no test red.
- 2026-12-05 · script-landing · Q38 · 16 mounted cases are the only cover of a module path; the sort file lists them, and each could move to an interface test.
- 2026-12-05 · script-landing · Q7 · src/lib/turnPipeline/scriptLanding.replay.test.ts:53 asserts on the mode record's own literal and calls no code.
- 2026-12-05 · script-landing · src/lib/turnPipeline/scriptLandingBetweenTurns.ts:100-172,194-269,291-330 · 91 mutants survive the module's own tests, mostly ConditionalExpression and LogicalOperator: the switch runs a commit fires, the stop checks and the land helpers; the mounted tests cover those lines.
- 2026-12-05 · script-landing · src/lib/turnPipeline/scriptLandingTurn.ts:121-125,150-154,172-201 · 26 mutants survive the module's own tests: the stat response's lay-down and the output run's finish.
- 2026-12-05 · script-landing · src/lib/turnPipeline/turnLanding.ts:491 · an ArrayDeclaration mutant survives.
- 2026-12-05 · script-landing · src/lib/turnPipeline/scriptLanding.ts, src/lib/statCodeTestRun.ts, src/lib/openingState.ts, src/lib/statCodeTurn.ts · the close ran no mutants on these: two passed the 5-minute cap and two fell outside the 20 minutes.
- 2026-12-06 · library-migration · Q16 "returns the same object when nothing changes" · The stat-list guard rebuilds a save copy that holds an empty stats, stat group or stat link list, so its snapshot is rebuilt on each load until the save is written again; not verified that play writes an empty list.
- 2026-12-06 · library-migration · src/lib/entityFile.ts:347,368,395-419,469,481,500 · 29 mutants survive in the character card's row, link-override and trait field readers (ConditionalExpression, LogicalOperator, ArrayDeclaration, StringLiteral, ArrowFunction, ObjectLiteral, BooleanLiteral, Regex).
- 2026-12-06 · library-migration · src/lib/entityImages.ts:112 · a MethodExpression mutant survives the gallery step's reference-kept check.
- 2026-12-06 · seasonal-menu · Q5 "The still scene shows 100% at once" · A cap paints one frame at the old thickness when the scene turns on or the menu returns (SeasonCap.tsx settled state).
- 2026-12-06 · seasonal-menu · ticket 06 "The scrollbar track does not move" · The scroll thumb is slightly longer while the cap room is open; only the track was measured.
- 2026-12-06 · seasonal-menu · ticket 06 "on its top edge" · On the bordered event banner the cap sits 1 px lower and 2 px narrower than its surface.
- 2026-12-06 · seasonal-menu · ticket 06 cap room · The list root and viewport take no pointer events while the room is open, so a click on empty list area falls through; not checked live.
- 2026-12-06 · seasonal-menu · ticket 06 cap room · The scroll-linked clip has no automated test; one Playwright sample at landing is the only proof.
- 2026-12-06 · seasonal-menu · ticket 05 lifecycle · The presents' frame loop and visibility listener have no unmount test.
- 2026-12-06 · seasonal-menu · src/lib/seasonSchedule.ts:22 · a Regex mutant survives the dev date parse (the start anchor removed).
- 2026-12-06 · seasonal-menu · src/lib/seasonSchedule.ts:26 · LogicalOperator and ConditionalExpression mutants survive the date round-trip check.
- 2026-12-07 · catalog-move · spec.md "Code does not change the case of catalog text" · `EditorFindBar.tsx:346` and `VariableMenu.tsx:147` lowercase a catalog label in code; the staff sentences in `RemoteWorldCard.tsx:177` and `CommunityCreationsBrowser.tsx` lowercase a catalog kind noun.
- 2026-12-07 · catalog-move · Q4 "no inline player-facing text" · Item icon names (`itemIcons.ts:90`, shown by `ItemIconPicker.tsx`) stay English with no ruling and no exemption.
- 2026-12-07 · catalog-move · ticket 25 "the call's own arguments only" · The guard's callee exemption also passes a string in the receiver of an exempt call (`eslint.literal-guard.js:380-394`, and the selector form at 294); no hit today.
- 2026-12-07 · catalog-move · src/lib/conditionClauseWords.ts:62-625 · 285 of 657 mutants survive the module's own test (StringLiteral and ObjectLiteral in the fixed and UI shape tables, Regex in the tag parse); only the callers' tests pin the tables.
- 2026-12-07 · new-year-menu · Testing Decisions "Main menu render check" · The main menu seam does not check that reduced motion requests no show frame and writes no record; only the overlay suite does.
- 2026-12-07 · new-year-menu · src/lib/seasonSchedule.ts:33 · a Regex mutant survives the dev date parse (the start anchor removed).
- 2026-12-07 · new-year-menu · src/lib/seasonSchedule.ts:37 · LogicalOperator, EqualityOperator and ConditionalExpression mutants survive the time-of-day range check.
- 2026-12-07 · ticket-flow-speed · Q20 · The repeat audit after 50 or more tickets is not run; it also measures Q16 (batched reads) and Q26 (the queue).
- 2026-12-07 · ticket-flow-speed · Q48 · Prepare gives back a carried edit to another ticket's file that was claimed after the entry, and the take then skips it, so that ticket's landing can refuse with "has changes besides the claim" (from reading the code, not reproduced).
- 2026-12-07 · ticket-flow-speed · Q36 · The flaky rule compares with the latest earlier line that has a tree, so it skips a dirty-tree run in between and can list a test too often.
