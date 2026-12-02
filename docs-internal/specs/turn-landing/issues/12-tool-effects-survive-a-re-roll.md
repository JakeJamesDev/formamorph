# 12: Tool Effects Survive A Stat Re-Roll

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

## What to build

An Effect that a Script World Tool's On Call script applied in a turn is still held after a stat re-roll (Q22).

Today a stat re-roll lays the saved On Call writes on with no script run, and those saved writes carry no Effect writes. The Effect disappears, with its stat changes and traits. The Effects spec named this as a follow-up.

- **Save shape (Q17, Q22).** A saved On Call write carries the script's Effect writes, in the shape ticket 06 added. It is absent when the script wrote none.
- The stat re-roll lays the Effect writes on with the other saved On Call writes, starting at the time the live turn applied them. The copy is held when the landing reads the Effect copies, so it can end or run its Each Turn script that turn, as in the live turn.
- A Tool call saved without Effect writes replays as it does today.
- The Effects spec's named follow-up for this is marked done.

## Acceptance criteria

- [x] A mounted test plays a turn whose On Call Tool script applies a timed Effect, then re-rolls the stats: the copy, its end time, its stat change and its trait match the turn. It fails on the code before this ticket. (`GameViewer.rerollSavedWrites.test.tsx`, "lands the copy, its end…"; red with the Effect writes left out of the save)
- [x] The same with an On Call script that removes an Effect: it stays removed after the re-roll. ("keeps an Effect that the script removed off"; red the same way)
- [x] An On Call copy shorter than the turn ends in the turn and in the re-roll, with the same log lines. ("ends a copy shorter than the turn, with the turn's log lines")
- [x] A saved Tool call without Effect writes re-rolls with no error and no Effect change. ("changes no Effect for a call saved without Effect writes")
- [x] A save file with the new data loads; a save file without it loads. ("loads a save with / without the writes, and re-rolls it")
- [x] No tell or shown image of the Tool call is doubled by the re-roll. ("shows its message and its image once")
- [x] Changelog fragment written, under Fixed. (two fragments, under Fixed / In Game)
- [x] The Landed section states the save-shape change. (below)

For you: in a world with a Tool whose On Call script applies an Effect, play a turn where the AI calls it, re-roll the stats, and check the Effect is still on the Effects tab.
- [x] Added by Q47: a stat re-roll keeps the Body, and what is worn, that an On Call Tool or a During AI Output script set. ("keeps the Body and what is worn that … set", both cases; red with the Body writes left out of the save)

## Landed

**Save-shape change (reminder):** two additive changes to `SavedScriptWrites`, the shape that a Tool call's `writes` and each `outputWrites` entry use. No migration, no version step.

- `effects?` is now stored on On Call calls too: Effect applies and removals, in write order. One apply with a UUID is 102 bytes.
- `bodies?: { owner: string; pick: BodyPick }[]` is new, on On Call calls and output entries: the base Body assignments, in write order. `owner` is the owner key: the empty string for the played Persona, else the entity id. One write with a UUID is 90 bytes. Absent when there are none.

Sizes are of built examples. No played save was measured.

**What the player sees**

- While Regenerate Stats runs, the player's own stats show their values from before the turn. Entity stats and traits already did.
- When no replayed run wrote anything, the re-roll's stat request reads the stats from before the turn, as the turn's own request did. It read the end-of-turn stats before.
- The re-roll's stat request reads what the runs wrote, without the changes their Effects made, as the turn's request did.

**How it replays**

- Each saved call is its own run, in call order, in both re-rolls (Q46).
- The results start from what the calls wrote, else from the live state, as in the live turn. Reading the live state replaces the ruled "settled state, else the before box's": the review found that the settled state drops a before box's placeholder, lore and media writes, and a start script's Effect under a before box that writes.
- The During AI Output writes land over what the runs wrote, without their Effects' changes, as ticket 06 left it.

**Probe**, stat re-roll against the live turn. Nerve starts at 50 and Steady gives +5; "read" is After the AI copying Nerve to Vigor. "Field only" is the code before this ticket with the Effect writes stored.

| Case | Live turn | Field only | Now |
| --- | --- | --- | --- |
| On Call apply, read | Nerve 55, read 55 | read 50 | same |
| Before -10, On Call apply | Nerve 45 | 55 | same |
| Before -10, On Call apply, read | 45, read 45 | 55, read 40 | same |
| On Call apply, Inventory pass, read | 55, read 55 | 50, read 50 | same |
| Before -10, On Call apply, Inventory pass, read | 45, read 45 | 40, read 40 | same |
| On Call instant apply after Before -10, read | 45, read 45 | 55, read 40 | same |
| Call 1 applies, call 2 Nerve -3 | 47 | 52 | same state; the log says -8 for -3 |
| Before -10, then the same two calls | 37 | 42 | same |
| On Call apply, After -7 | 48 | 43 | same |
| Before box applies, Inventory pass, read (no Tool write) | 55, read 55 | 50, read 50 | same |
| Before -10 and apply, read (no Tool write) | 45, read 45 | 40, read 40 | same |
| Before box applies, On Call Luck +2, Inventory pass, read | 55, read 55 | 50, read 50 | same |
| Before box applies, After Nerve -7 (no Tool write) | 48 | 43 | same |
| Output run applies only, Inventory pass, After Luck +4 | Luck 54 | 58 | same |

20 more rows matched: a stat write beside the apply, an output write beside it, a short copy, a removal and a clock advance among them. The rows compared the state, the log lines and the stat request's stat lines. The before-box and output rows are drift that was on main with no Tool involved; the same lines fix them.

**Known gaps and findings**

- (a) A later call or an output script can read the stats before an earlier call's Effect settles, and save a value that lands over it. The re-roll ends at the same value, but its log line shows another change (Nerve -8 for -3).
- (b) An older save's calls without Effect writes replay as before, but one run per call. In the probe a Tool that gives an item with an owned +5, then a call that sets Nerve -3, ended at 47 in all three. Only the log order and amounts differ. One difference is a fix: an item a Tool gave after a Before the AI stat change now gives the turn's 45, where the re-roll gave 55.
- (c) Choices re-roll: after a call that wrote a stat and applied an Effect, After the AI reads the Effect's change; live it does not. Ticket 06 named the same gap for output writes. Read from source, not run.
- (d) Live turn fault, not changed: an On Call Tool that writes a stat and applies an Effect loses the Effect's stat change when an Inventory pass also lands (Nerve 37 for 42). The re-roll matches it. Seen in the probe.
- A thinking turn can render an Effect before the output run opens. Then the live run reads the Effect's change and the re-roll's does not. Read from source, not run.

**Not verified**

- The field sizes on a played save.
- The gaps marked read from source.
- A Stop during the waits this ticket adds has no new test. Each wait checks the Stop, and the existing Stop tests pass.

**For you**

- in a world with an On Call Tool that gives a timed Effect, play a turn where the AI calls it, re-roll the stats, and check that the Effects tab shows the same Effect and time left.
- in a world with a script that sets a Body, play a turn where it fires, re-roll the stats, and check the Body and what is worn.
- watch the stats while Regenerate Stats runs: they show the values from before the turn until the new ones land.
