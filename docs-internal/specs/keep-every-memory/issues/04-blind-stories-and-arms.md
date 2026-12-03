# 04: Blind Stories And Probe Arms

Status: ready-for-human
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

- [x] Three or more scripts parse, and every fact's patterns match a hand-written right answer and reject a hand-written wrong one (`memory-story-scripts.test.ts`: 3 scripts, 91 checks, also against 14 no-answer replies and the twin of each pair)
- [x] The report splits absent from misread facts, by script and by fact, and leaves each fact out in turn (`memory-story-report.ts`, `memory-story.test.ts`)
- [x] The frozen selector gives the same requests as the app's today, byte for byte (`memory-frozen-selector.test.ts`: 36-turn story with rollback, pins and malformed replies, plus a pinned hash)
- [x] A long story overflows its window near turn 60, shown by the band's counts (first trimmed turn 65 and 67, 71 and 54, 65 and 48; 58-68 of 107 memories ride at turn 110)
- [x] The pilot's variance and the chosen sample are in the notes ("Blind story scripts and probe arms")

## Landed

Sample for ticket 05: **80 chains for facts** (20 for each of 4 scripts) and **102 for long sessions** (34 for each of 3). The pilot is for variance only and decides nothing:
keep minus today +6.5 at turn 50 (95% +0.6 to +12.4, mostly the older script), keep+new minus today+new +0.0 at turn 110 (-8.0 to +8.0).

- Blindness is partial: the authors' context held CLAUDE.md and the memory index, and the validator printed a few lines of its own test. They opened no other file. Checks were repaired after the pilot replies were read, by the same authors, from a neutral rule. I edited ten `captured` patterns and one reject myself.
- The long windows are small (3,800-3,950 tokens), because summaries average 95-103 characters.
- Free endpoint only. No paid call was made.

**Not verified**

- None.

**For you**

- None.
