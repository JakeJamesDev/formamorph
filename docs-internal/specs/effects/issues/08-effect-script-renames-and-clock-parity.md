# 08: Effect Script Renames And Clock Parity

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Spec: `docs-internal/specs/effects/spec.md` (Script surface, R14, R28, R31)

Model rationale: the rename and Find All Uses code is wide, and the parity edge sits in the Turn Commit order.

## What to build

Effect scripts take part in renames and Find All Uses like every other script home. Renaming a stat, trait or Effect rewrites the code inside Effect scripts that names it, and Find All Uses lists those scripts. A re-roll also matches the live turn when an After the AI script changes the turn's minutes. Both use the turn's final end time.

## Acceptance criteria

- [ ] Renaming a stat, a trait or an Effect rewrites each Effect script that names it. One test per kind.
- [ ] Find All Uses lists Effect scripts that name a stat, trait or Effect, and opens the Effect when its row is clicked.
- [x] When an After the AI script changes the turn's minutes, copies applied after the narration (Inventory pass, During AI Output, After the AI) end relative to the final end time in the live turn, as they do in the re-roll. A parity test covers it. `GameViewer.eachTurn.test.tsx` "ends an After the AI copy relative to the final end time…" (live and re-roll) and "ends a During AI Output copy…" (live only); `effectSettle.retime.test.ts` checks retime against a settle at the final end for refresh, extend and stack. Both go red with the retime removed.
- [x] Changelog fragment written. `docs-internal/changelog.d/effects-08.md`.

## Landed

**Not verified**

- Renames in Effect scripts: built on branch `claude/modest-moore-d47f8e` (commit 17319cb82), not on main at prepare. Spec session ruling: ticket 08 builds only R32.
- Find All Uses for Effect scripts: in progress in the "Find All Uses for item and Effect scripts" session, branch `claude/optimistic-carson-a5979f`.
- Inventory pass copies: no view test. They land through the same retime, which the unit test covers.
- During AI Output in the re-roll: the stat re-roll drops those writes (turn-landing ticket 06), so that case has a live-only test.
- Known gap (R32): a held copy whose end falls between the provisional and the final end can differ from the re-roll. An Extend keeps its live end, and a Refresh logs no ended and started lines live. A Refresh that leaves the end unchanged is not retimed.

**For you**

- Play a turn where an After the AI script applies a timed Effect and calls `clock.advance`. The Inventory tab shows its time left from the turn's end, and Regenerate Stats keeps it.
