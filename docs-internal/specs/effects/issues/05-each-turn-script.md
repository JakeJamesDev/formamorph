# 05: Each Turn Script

Status: ready-for-agent
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/effects/spec.md` (Turn Pipeline, Q8, Q10)

Model rationale: a new Script timing inside the Turn Commit order, with re-roll parity.

## What to build

An Effect can carry an Each Turn script. While the Effect holds, the script runs once per turn per copy, after expiry and before this turn's applications. `self` is the Effect (the shape ticket 04 built), `owner` is the holder, and the story minutes that passed are readable. A long rest runs it once with the full elapsed time. A stat re-roll gives the same result.

## Acceptance criteria

- [ ] The Effect editor has an Each Turn script box with the usual completions and diagnostics.
- [ ] A `computeTurnCommit` test shows the order: expiry, then Each Turn, then this turn's applications.
- [ ] The script reads elapsed minutes; a 3-hour rest runs it once with 180.
- [ ] A Stack Effect with three copies runs the script three times.
- [ ] A stat re-roll produces the same stats and log lines as the live turn.
- [ ] A stat re-roll runs expiry too, at the live turn's time. Reproduce first: a review read from code that `handleRegenerateStats` restores the pre-turn ledger and replays uses, but only the live commit calls `landEffectExpiry`, so a copy that ended that turn may come back (an extra Stack copy, or an Extend on the revived copy). A test covers a copy ending on the re-rolled turn under Stack and Extend.
- [ ] Test Code can run an Each Turn script against a sample holder.
- [ ] Changelog fragment written.
