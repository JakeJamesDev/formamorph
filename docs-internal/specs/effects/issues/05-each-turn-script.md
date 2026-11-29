# 05: Each Turn Script

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/effects/spec.md` (Turn Pipeline, Q8, Q10)

Model rationale: a new Script timing inside the Turn Commit order, with re-roll parity.

## What to build

An Effect can carry an Each Turn script. While the Effect holds, the script runs once per turn per copy, after expiry and before this turn's applications. `self` is the Effect (the shape ticket 04 built), `owner` is the holder, and the story minutes that passed are readable. A long rest runs it once with the full elapsed time. A stat re-roll gives the same result.

## Acceptance criteria

- [x] The Effect editor has an Each Turn script box with the usual completions and diagnostics. `EffectScripts` reuses `ScriptsSection` on the new `effect` surface; `statCodeAnalysis.test` reads its unknown-name diagnostic. No browser frame.
- [x] A `computeTurnCommit` test shows the order: expiry, then Each Turn, then this turn's applications. `computeTurnCommit — Effects › Each Turn` shows ended copies never tick and copies started this turn are not in the list; `effectSettle.test` shows an application ends its own due copies first (R30).
- [x] The script reads elapsed minutes; a 3-hour rest runs it once with 180. `GameViewer.eachTurn.test` "runs once over a 3-hour rest"; `statCodeTurn.eachTurn.test` reads `args.minutes` 180.
- [x] A Stack Effect with three copies runs the script three times. `GameViewer.eachTurn.test` "runs once per copy of a Stack Effect".
- [x] A stat re-roll produces the same stats and log lines as the live turn. `GameViewer.eachTurn.test` re-roll block: stats, ledger end times and log lines under Stack and Extend, and Each Turn ticks once more.
- [x] A stat re-roll runs expiry too, at the live turn's time. Reproduce first: a review read from code that `handleRegenerateStats` restores the pre-turn ledger and replays uses, but only the live commit calls `landEffectExpiry`, so a copy that ended that turn may come back (an extra Stack copy, or an Extend on the revived copy). A test covers a copy ending on the re-rolled turn under Stack and Extend. Reproduced: with the re-roll's expiry removed, "ends a stack/extend copy the turn outlasted" fails (the copy and its −5 come back).
- [x] Test Code can run an Each Turn script against a sample holder. `statCodeTestRun.effects.test`: the persona holds it over a one-hour turn.
- [x] Changelog fragment written. `docs-internal/changelog.d/effects-05.md`.

## Landed

Spec rulings used: R14 (`self` shape), R28–R31 (asked for this ticket), plus the R31 split: Before the AI and At Game Start applications start at the turn's start.

**Not verified**

- Nothing unticked. One parity edge stays open: when an After the AI script sets the turn's minutes, the live turn's Inventory pass, During AI Output and After the AI applications start at the turn's end as the narration knew it, while the re-roll uses the final end. No test covers that case.

**For you**

- World Items → Effects: open an Effect and add a script under **Scripts**. Check the box reads well below the Traits rows, and Test Code runs it.
- Play a turn with a poison Each Turn script and a long rest, and check the stat drops once by the full rest.

**Follow-ups named, not built**

- A stat, trait or Effect rename does not yet rewrite code inside Effect scripts, and Find All Uses does not list them (`statCodeRename.ts`, `statCodeTargets.ts`).
