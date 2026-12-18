# 03: Blind Scripts and Probe Plan

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: test material and a written plan; no prompt, save or world change, and the spec fixes the statistics.

## What to build

The story set and the frozen plan for the server-pc simulation (spec: Blind scripts, Simulation on server-pc).

**Go check first.** Read 02's `## Verdict`. Unless it says pass, change nothing, set this ticket back to `ready-for-agent`, and report to the spec session.

- At least four new scripts in different genres, written by an agent that has not read the prompts, the notes, any result or the existing story scripts. Each holds planted open facts, threads that end, at least two pairs of similar threads where only one ends, and cues for continuity grading.
- Summaries at realistic length. Scripts reach 01's long-save bands at production's keep rate, as scripted prefixes with real selector verdicts on them; live play covers only the stretch before each checkpoint.
- The plan, committed before any scored run:
  - One primary measure per group (continuity, facts, preference, dialogue) with its scale and unit (Q25).
  - Graders for each submeasure, and the hand-read sample for precision and recall.
  - The arms, the positive control and its expected size, the A/A rule, the stand-in bars and their distances.
  - Judge-user agreement bar and the blind rating tool for the user's sample.
  - The GPU hours of the design.

## Acceptance criteria

- [ ] At least four blind scripts, with the author's brief recorded
- [ ] Each script reaches the long-save bands as scripted prefixes with real verdicts
- [ ] The plan holds every item above and is committed before any scored run
- [ ] The plan names the judge model and its cost

For you: approve the plan and its GPU hours before ticket 04 starts.
