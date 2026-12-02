# 04: Blind Stories And Probe Arms

Status: ready-for-agent
Blocked by: 03, 14
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Test design decides whether the rest means anything.

## What to build

**Go check first.** Read the `## Verdict` of 14. Unless it says continue, or a line in it records that the user chose to continue, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session.

At least three new story scripts and the probe arms every later test uses (spec: Probes).

- **Scripts** in different genres, written by an agent that has not read the prompts, notes or results. Each has open facts, replaced threads, and at least two pairs of similar threads where only one ends. Each fact has its source turn, a pattern for the summary, and patterns for right and wrong answers. Each has indirect cues and an action that touches a finished thread, for the played stories. Long versions run 100 turns or more, with facts dense enough for the window to overflow near turn 60.
- **Arms:** keep all; today's selector, as a frozen copy that stays when the app's is removed; the new trimming behind a probe switch (opening last, then oldest pins, then unpinned oldest first); today's selector with the new trimming.
- **Pilot:** two chains per script. From the paired variance, set the chains needed for Q22's bound at 80% power and write the number down.
- The probe fails when the world, trait, location or cast is missing from the request. It asks each question twice, with no "not stated" hint.

## Acceptance criteria

- [ ] Three or more scripts parse, and every fact's patterns match a hand-written right answer and reject a hand-written wrong one
- [ ] The report splits absent from misread facts, by script and by fact, and leaves each fact out in turn
- [ ] The frozen selector gives the same requests as the app's today, byte for byte
- [ ] A long story overflows its window near turn 60, shown by the band's counts
- [ ] The pilot's variance and the chosen sample are in the notes
