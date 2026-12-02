# 16: Stop Restores A Choices Re-Roll

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

A player who presses Stop while a turn's choices re-generate gets the turn's choices back, and nothing from the stopped re-roll reaches a newer turn (Q34).

Found by ticket 03, read from source, not run:

- The Stop takes the branch meant for a new turn. It snapshots the page with the choices cleared, or on a loaded save it flags the turn's AI context entry as aborted.
- The re-roll's cleanup then sets the old choices, also over a newer turn the player has sent since.
- Its quiet replay takes no Stop signal, so it can still patch what a newer turn's scripts read.

- Start with mounted tests that reproduce each part. If a part does not reproduce, record the state read and close that part as a finding.
- A Stop of a choices re-roll puts the turn's own choices back at the press, before the input unlocks, and the page snapshot holds the turn as it was.
- After the Stop, the stopped re-roll writes nothing: no choices, no turn read, no stored-turn patch.
- Use the Stop signal and the guard ticket 03 added for the stat re-roll. The choices re-roll stays outside the Turn Landing (Q4).

## Acceptance criteria

- [x] A mounted test stops a choices re-roll while its request runs: the choices shown and stored are the turn's own, and paging back and forward shows them. It fails on the code before this ticket, or the Landed section says it did not reproduce and shows the state read. `GameViewer.choicesRerollStop.test.tsx`, the six request cases; red before the fix.
- [x] A mounted test stops a choices re-roll, then sends a new turn: the new turn's choices and what its scripts read are its own. "writes nothing into a turn sent after it" and "shows nothing of a new turn's scripted choices"; red before the fix, and the script-read half is red without the replay's signal check.
- [x] A mounted test on a loaded save: the Stop does not flag the turn's AI context entry as aborted. "leaves the AI context entries of a loaded save alone". It did not reproduce: see Findings.
- [x] A choices re-roll that completes is unchanged: the existing choices re-roll tests pass untouched. `GameViewer.choicesWrite`, `choicesReRollTools` and `rerolls` tests, not edited.
- [x] A Stop of a stat re-roll is unchanged: ticket 03's tests pass untouched. `GameViewer.rerollStop.test.tsx`, not edited.
- [x] Changelog fragment written, under Fixed. `docs-internal/changelog.d/turn-landing-16.md`, In Game.
- [x] World and save `.json` shape unchanged. No type or stored field changes.

For you: re-generate a turn's choices and press Stop at once; check the old choices are back, then send a turn and check its choices are its own.

## Landed

**Findings**

- Reproduced in mounted tests: the press left the choices empty or half drawn, the page snapshot held no choices, and the cleanup wrote the old choices over a newer turn and over a loaded save. It also released a newer turn's choices before its scripts had set them.
- Reproduced with the new signal check removed: a stopped quiet replay put the old page into a newer turn, and a switch script of that turn read it.
- Did not reproduce: the AI context flag on a loaded save. State read: a view that loads a save holds no AI context entry, and a turn stopped or failed before its message has its entry flagged already. The Stop no longer takes that branch.
- The choices re-roll keeps its Stop in its own ref (Q38). A player's trait switch run that was open at the Stop, or that ended during the re-roll, still lands; both tests also pass on the old code.
- A loaded save abandons the choices re-roll (Q38).
- The clear of the script reads is one function, extracted from the stat re-roll's restore and also called at the end of every re-roll. The stat re-roll clears the same four reads at the same points.
- Each guard was removed in turn and a test failed, with two exceptions, under Not verified.

**Not verified**

- The signal check between the opening's start scripts and its before box: the check after the before box covers the writes.
- The release of the held choices at a Stop: every later turn and scripted re-roll sets that state again, so no test can see it.
- Named gap, read from source, not run: after a load abandons a re-roll of either kind, the game stays busy until the open script run ends. A Stop in that window takes the branch for a new turn over the loaded save. It is ticket 03's behavior and is not changed here.
- Nothing was played in the live game.

**For you**

- Re-generate a turn's choices and press Stop at once; check the old choices are back, then send a turn and check its choices are its own.
