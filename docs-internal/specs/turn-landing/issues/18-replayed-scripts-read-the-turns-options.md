# 18: Replayed Scripts Read The Turn's World Options

Status: ready-for-human
Blocked by: 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

In a re-roll, the After the AI scripts and Option-gated traits read the World Option values the turn gave them (Q40, from Q3).

Read from source by ticket 14, not run: a replay does not reset World Option values. Ticket 14 made the start, before-box and On Call runs read the pre-turn snapshot's values with the replay's own writes. The replayed After the AI batch, Option-gated traits and the Options the player sees during the re-roll still read the values from after the turn.

- Start with mounted tests that reproduce it. If a part does not reproduce, record the state read and close that part as a finding.
- In a stat re-roll, the before box, the After the AI batch, item scripts and Option-gated traits read the snapshot's values, as the live turn's did (Q44). Earlier scripts of the same batch count. The per-turn settle, its switch runs and Each Turn read the latest values. A script that toggles an Option (`options.X = !options.X`) ends with the turn's value after any number of re-rolls.
- The Option values the re-roll leaves are the ones its replay wrote, over the pre-turn values. A Stop puts the turn's values back (ticket 03's captured state already holds them).
- The choices re-roll takes the same read, in the view (Q4 stands). It keeps no Option write, as today.
- Use the gates and the snapshot reads ticket 14 built. Add no saved field.

## Acceptance criteria

- [x] A mounted test: an After the AI script branches on an Option that an earlier script of the turn set; the turn and its stat re-roll take the same branch. It fails on the code before this ticket, or Landed says it did not reproduce and shows the state read. Verified: `GameViewer.rerollOptions.test.tsx`, 'lands what the turn landed, twice'; the old batch read turned 23 of 47 tests red.
- [x] A mounted test: an After the AI script toggles an Option; after two stat re-rolls the Option holds the turn's value. Verified: same file, 'an earlier After script flips' and 'a later After script flips', from both starting values.
- [x] A mounted test: a trait gated on an Option is in force in the re-roll exactly when it was in the turn. Verified: same file, the rows that take the gated trait.
- [x] The same branch test for the choices re-roll. Verified: same file, 'offers what the turn offered'; the old read turned 20 of 47 tests red.
- [x] A stopped re-roll leaves the Options as the turn left them (ticket 03's tests pass untouched). Verified: `GameViewer.rerollStop.test.tsx`, untouched.
- [x] Ticket 14's mounted gate tests pass untouched. Verified: `GameViewer.rerollStatGates.test.tsx`, untouched.
- [x] Changelog fragment written, under Fixed, if a visible difference reproduced in a released feature. Verified: `docs-internal/changelog.d/turn-landing-18.md`; Option writes are in v3.9.0.
- [x] World and save `.json` shape unchanged. Verified: read from the diff; nothing new is stored.

For you: in a world whose After the AI script flips an Option each turn, play a turn, re-roll the stats twice, and check the Option reads as after the turn.

## Landed

**Reproduction** (mounted probe on the code before this ticket; Option Lit starts off)

| The turn | After the turn | Re-roll 1 | Re-roll 2 |
|---|---|---|---|
| After the AI toggles | on | off | on |
| Before box and After the AI both toggle | on | off | on |
| Start script and before box both toggle | on | off | off |
| A trait gated on Lit is held, After the AI toggles | in force | not in force | in force |
| Before box toggles, After the AI reads | reads off | reads on | reads on |

The choices re-roll had the same fault: its choice script read the Option from after the turn.

**What landed.** The before box, the After the AI batch and the item scripts read the values the turn was sent with. The stat re-roll also resets the Options to them, so a toggle ends where the turn's did. The per-turn settle, its switch runs and Each Turn read the latest values. Option stat rows and Option placeholder pins follow, in scripts, in stat names and in the stat request.

**An Option the player changed between the turn and the re-roll goes back to its value from before the turn,** as a trait they switched does.

**Changed from ticket 14.** The before box no longer reads the start script's Option writes, and the On Call replay no longer reads the writes before it. The gates still count those writes.

**A second live rule, found here.** When no On Call or During AI Output run left code state and no item moved, the live batch takes its placeholder pins and stat rows from the latest Options, while `options` reads the sent ones. The re-roll does the same (`latestOptions`).

**How.** The stat re-roll's own render answers every gate and pin read with the sent values (`turnOptionsRef`, `optionsRead`), as the live turn's send render does; later renders read their own. The quiet replay takes them as a parameter. The output replay reads the sent values plus the On Call writes, as the live one did.

**Turns saved earlier.** A turn with no `edits` list in `scriptMemory` keeps its Options as they stand. Its before box reads as above, since that read needs no saved data.

**Findings for the user**

- The live turn's stale read, left as it is: an After the AI script does not read an Option that the before box, a start script, an On Call Tool or an output script set in the same turn. Probe, Lit off: each of them turned Lit on, and the After script read off. Lit on: each turned it off, and the script read on. In such a turn `options.Lit` and a placeholder that Lit pins can disagree.
- A fault outside this ticket, seen in a mounted probe with no Option write (deterministic in two runs): when the Inventory pass gives an entity an item that grants a trait, that trait's switch script moved two global stats in the stat re-roll and not in the turn as read. That run is detached (`void fireSwitchScripts` in `landInventoryPass`). The test row reads its Option through a Code Pin instead of a stat.
- A new turn whose After the AI run failed to set up, and that wrote no memory, stores no `edits` list, so a re-roll treats it as an earlier turn. Read from source.

**Not verified**

- These reads follow the same rule, and no test turns red without them: the pins that resolve `previous`, the trait rows an ending Effect settles under, the quiet replay's Inventory pass, the entity bounds a quiet run lays, and entity stat text in the stat request.

**For you**

- In a world whose After the AI script flips an Option each turn, play a turn, re-roll the stats twice, and check the Option reads as after the turn.
