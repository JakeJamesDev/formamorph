# 03: Blind Scripts and Probe Plan

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: test material and a written plan; no prompt, save or world change, and the spec fixes the statistics.

## What to build

The story set and the frozen plan for the server-pc simulation (spec: Blind scripts, Simulation on server-pc).

**Go check first.** Read 02's `## Verdict`. Unless it says pass ("pass with caveat" counts), change nothing, set this ticket back to `ready-for-agent`, and report to the spec session.

- At least four new scripts in different genres, written by an agent that has not read the prompts, the notes, any result or the existing story scripts. Each holds planted open facts, threads that end, at least two pairs of similar threads where only one ends, and cues for continuity grading.
- Summaries at realistic length. Scripts reach 01's long-save bands at production's keep rate, as scripted prefixes with real selector verdicts on them; live play covers only the stretch before each checkpoint.
- The plan, committed before any scored run:
  - One primary measure per group (continuity, facts, preference, dialogue) with its scale and unit (Q25).
  - Graders for each submeasure, and the hand-read sample for precision and recall.
  - The arms, the positive control and its expected size, the A/A rule, the stand-in bars and their distances.
  - Judge-user agreement bar and the blind rating tool for the user's sample.
  - The GPU hours of the design.

## Acceptance criteria

- [x] At least four blind scripts, with the author's brief recorded: four scripts in four genres; brief in `blind-script-brief.md`; `memory-long.test.ts` runs the checker on each (18 tests pass). Blindness is partial (see Not verified)
- [x] Each script reaches the long-save bands as scripted prefixes with real verdicts: frozen selector on `gemma-4-e4b-heretic-q8` over turns 1-248 and 1-468; stored bands are B3 at 260 and B4 at 480; keep rates 51-66%; 0 malformed replies
- [x] The plan holds every item above and is committed before any scored run: `probe-plan.md`; no scored run exists yet; gates green (typecheck, lint, affected tests)
- [x] The plan names the judge model and its cost: Claude Sonnet 5.5, about $24, cap $40 (section 8)

## Landed

Four blind scripts (noir, wasteland, village, gothic), a checker with tests, a verdict runner, and the plan in [probe-plan.md](../probe-plan.md). Author brief: [blind-script-brief.md](../blind-script-brief.md). The spec session ruled: checkpoints in B3 and B4, no B5; judge is Claude Sonnet 5.5. Spec.md does not yet hold the B5 ruling.

**Not verified**
- Blindness is partial. The authors' context held the project instructions, and the notes were revised twice after a selector result (a first run kept 97% of notes, far above production).
- noir and village have 89 and 169 actions under 12 words; wasteland and gothic were padded. About 4 played actions per script end in a filler clause. Ticket 04 strips them before the pilot.
- The checker does not count planted facts or cast size, or action length.
- Today's selector lets go of almost no asked fact (0-2 per checkpoint), so the facts measure may have little room. The positive control tests that.
- The 1.4 min per chain-checkpoint behind the GPU hours is estimated from measured speeds, not run as a whole.
- Preference, contradiction judge and rating tool are specified, not built. The judge-user bar is untested.
- No script reaches B5; the cost gate covers it.
- The plan's control is a 40% drop, not margin-sized (marked in the plan).
- Judge cost and GPU hours are estimates.
- Server-pc preset is edited and still in place: `/etc/llama/models.ini` has `c = 36864` for `gemma-4-e4b-heretic-q8` (two slots of 18,432). Restore: `ssh server-pc 'sudo cp -p /etc/llama/models.ini.bak-2026-12-19-longstory /etc/llama/models.ini && sudo systemctl restart llama-server'`. The model is loaded.
- Verdict runs need `BAND_EDGES` from the private bands note.
- The commit also carries the spec session's edits to tickets 02 and 06.

**For you**
- Approve the plan and its GPU hours before ticket 04 starts.
- Approve the judge model and cost (about $24, cap $40), the `mute` arm, the two-slot preset, and the large positive control.
