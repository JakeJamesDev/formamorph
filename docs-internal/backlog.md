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
