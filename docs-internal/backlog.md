# Backlog

Spec gaps that a close review found and deferred. None of them is player-facing harm: those block the close and become tickets.

Review this list before each release. Fix a line by opening a ticket or a spec for it, then delete the line.

One line per gap, newest last:

`- <YYYY-MM-DD> · <spec slug> · <spec line or ruling> · <the gap, one sentence>`

## Gaps

- 2026-12-01 · app-screens · T09-1 (Escape runs the leave step when no layer sits above it) · Escape typed in the Help window over a screen runs that screen's back step, because Help does not mark the press handled; new for Character Customization, where it goes Back or aborts the entry.
- 2026-12-01 · app-screens · Q3 (keep today's zoom) · A closing screen does not return focus to the control that opened it, as the Radix dialogs did, so keyboard players land on the page body.
- 2026-12-01 · app-screens · src/lib/surface/surfaceRegistry.ts:65,71 · BooleanLiteral and ConditionalExpression mutants survive the screen-flag reads (true in place of the check).
- 2026-12-01 · app-screens · src/lib/surface/surfaceRoute.ts:55-57 · StringLiteral and ObjectLiteral mutants survive the screen route rows ("" and {} in place of each row).
- 2026-12-01 · app-screens · src/lib/tutorials.ts:269-276 · StringLiteral, BlockStatement, ConditionalExpression, EqualityOperator and ArrayDeclaration mutants survive the reset-on-input-change guard; only the App-shell tour test covers it.
- 2026-12-01 · app-screens · src/lib/useReadmeVisibility.ts:7,16,26,42-46 · StringLiteral, BlockStatement, CallExpression, ArrowFunction, ConditionalExpression and ArrayDeclaration mutants survive.
- 2026-12-01 · linked-world-content · spec line 209 · The additional dropdown actions the spec left to design were never designed or ticketed.
- 2026-12-01 · linked-world-content · spec line 147 · The exact matching rules and validation gates the spec left open were never settled.
- 2026-12-01 · listing-details-speed · Open for the next iteration · The disabled Changelog switch has no tooltip saying why it is off.
- 2026-12-01 · listing-details-speed · Open for the next iteration · The window-visible timing has no target number to hold it to.
- 2026-12-01 · website-accounts · inventory.md, Adjacent findings · 11 source call sites still read `WorldStorageService.API_URL` instead of `src/lib/apiBase.ts`.
