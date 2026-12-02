# 14: Re-Roll Reads The Turn's Stat Enabled Gates

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

When a turn switched a stat on or off, a stat re-roll applies regen and the starvation penalty to the same stats the turn did (Q31, from Q3).

Read from source by ticket 05, not run: the Stat Enabled gates are held in one view ref that follows the latest render. The regen tick, the starvation check and the stat code preparation read it. In a re-roll it holds the gates as they are after the turn, so a turn that switched Hunger, Health or a regenerating stat off or on can change the penalty and the regen in the re-roll.

- Start with a test that reproduces it. If it does not reproduce, record the state read and close the ticket as a finding.
- The re-roll lands under the gates the turn landed under (Q36). The player's are the ones in force when the landing starts: sent-with, plus what the before box and On Call runs switched. Entity stats read the sent-with gates. In a re-roll both come from the pre-turn snapshot, with the replayed runs laid over for the player's. The live read does not change.
- If the pre-turn snapshot does not hold the gates, stop: a new saved field is a question for the user through the spec session (Q20).
- The choices re-roll gets the same read, in the view, if it has the same fault (Q28's pattern). Say in Landed whether it did.
- A script that switches a gate during the replay still takes effect from that point, as in the turn.

## Acceptance criteria

- [x] An interface test lands a commit in both modes; both pass the same gates to the regen tick and the starvation check. It fails on the code before this ticket. Verified: `turnLanding.test.ts`, 'the stat gates (Q36)'; the old module passed no gates.
- [x] A mounted test plays a turn whose script switches a regenerating stat off, then re-rolls the stats: regen and the starvation penalty match the turn. It fails on the code before this ticket, or the Landed section says it did not reproduce and shows the state read. Verified: `GameViewer.rerollStatGates.test.tsx`, 'switched off by an Option after the AI' and its neighbors. Probe numbers in Landed.
- [x] The same for a turn that switches a stat on. Verified: same file, 'switched on by' an Option and a trait.
- [x] Reinstating the old read fails the new tests. Verified: 16 mutations, each red, each restored; the old landing read turned 16 tests red.
- [x] The Landed section states where the gates come from in a re-roll, and whether the choices re-roll needed the fix.
- [x] Changelog fragment written, under Fixed, if the mounted test reproduced a visible difference. Verified: `docs-internal/changelog.d/turn-landing-14.md`.
- [x] World and save `.json` shape unchanged, unless the user ruled a field in. Verified: read from the diff; the gates are never stored.

For you: none.

## Landed

**Reproduction** (mounted probe on the code before this ticket; Hunger, a +3 regen stat and an entity's +7 regen stat share one gate; Health / player stat / entity stat)

| The turn's script | Turn | Re-roll before | Re-roll now |
|---|---|---|---|
| After: Option off, or a gating stat lowered | 495 / 103 / 107 | 500 / 100 / 100 | 495 / 103 / 107 |
| After: Option on | 500 / 100 / 100 | 495 / 103 / 107 | 500 / 100 / 100 |
| After: trait on | 500 / 100 / 100 | 500 / 100 / 107 | 500 / 100 / 100 |
| Output: Option off | 495 / 103 / 107 | 500 / 100 / 100 | 495 / 103 / 107 |
| After: Option off, one hour added | 490 / 106 / 114 | 500 / 100 / 100 | 490 / 106 / 114 |
| Before box: Option off | 500 / 100 / 107 | 500 / 100 / 100 | 500 / 100 / 107 |
| Before box: trait on | 495 / 103 / 100 | 500 / 100 / 107 | 495 / 103 / 100 |

**Where the gates come from.** `replayToAfter` derives them from the pre-turn snapshot (stats, traits, items, entity stats, Options, clock, start hour, weather) through `useStatGatesOffAt`, and lays each replayed run over it, the traits and stats its item and Effect writes settled included. Before-box and On Call runs read the snapshot's Options plus the replay's own writes: without that, a before box that set an Option wrote nothing and its gate was missed.

**Choices re-roll.** It had the same fault and took the same gates, in the view. Two mounted tests cover it; the 'after the AI' one is red when the old read is reinstated.

**Findings for the user**

- Named mode difference (Q36): the live extra-hours tick reads the rendered gates again (`turnLanding.ts`, `statGates()` in the `passTime(extraHours…)` call). A gate that the AI's own stat change or the clock crosses can count there or not, by whether React rendered during the wait for stat code. The re-roll is fixed. Read from source; the race itself was not run.
- A replay does not reset World Options (`layCodeState` in `GameViewer.tsx` leaves `worldOptionValues`). The replayed After the AI batch, Option-gated traits and the displayed Options read the values from after the turn.
- The Inventory pass checks whether a currency stat is on through the live gates (`statsOn` in `inventoryPassOver`, `GameViewer.tsx`), in both re-rolls. A turn that switched a currency's stat can pay differently in the re-roll. Read from source, not run; Q36 does not name the pass.
- Placeholder pins and trait gates in a replay still read the clock, the weather and the stat gates from after the turn (`pinsFor`, `inForceOn` and `gatedWorld` in `GameViewer.tsx`). The stat pass's chips outside its asked list can follow them. Read from source, not run.
- If one replayed run settles items or Effects and a later replayed run writes without a settle, the gates read the later run's state, which leaves the first settle out (`settled` in `replayToAfter`). Read from source, not run.

**Not verified**

- A gate on an item Condition in a mounted re-roll. The instances reach the same helper as the other inputs.

**For you**

- None.
