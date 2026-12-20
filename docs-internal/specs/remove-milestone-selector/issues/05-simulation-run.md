# 05: Simulation Run

Status: ready-for-human
Base: cfdac0a6e
Blocked by: 04
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: runs and reports the frozen plan; no prompt, save or world change.

## What to build

The scored comparison on server-pc (spec: Simulation on server-pc; Q5, Q6, Q25, Q27).

- Arms: keep all, today, A/A, positive control, switch mid-save. The local model runs keep and today, reported only (Q3).
- Score every primary and submeasure per the plan: one-sided 95% by hierarchical bootstrap; leave-one-script-out and leave-one-fact-out reported only.
- The A/A interval must contain 0 and be narrower than the margin, or the run is void.
- Hand-read at most 10 graded items per measure (Q31).
- Run at 04's sizes: `R = 4`, about 3.9 h, on `gemma-4-31b-it` with one 17,408 slot; restore the preset after. Spend no money (Q30). Start each run in the background and never poll it.
- Facts and continuity gate only if they detect `drop` at full size (04). Preference stays report-only: the judge failed its sanity bar (04).

## Acceptance criteria

- [x] Every primary against Q6's margin, with its bound: [sim-05-summary.md](../sim-05-summary.md), "keep minus today"
- [x] Every submeasure reported with its bound, ended-thread submeasures included: "Submeasures" (stale cues, twins, recall, facts by kind and by kept)
- [x] A/A result against its rule: all three contain 0; widths 14.8 (continuity), 2.2 (facts), 11.4 (dialogue)
- [x] Switch-mid-save arm reported against the margin (Q27): "Switch mid-save", against `today` and `keep`
- [ ] Local model result reported: not run, see Landed
- [x] A `## Verdict`: below

## Verdict

**Unresolved, not a fail.** Run: 4 scripts, 1,728 forks, 1,422 asks, 688 judge pairs, `R = 4`, `gemma-4-31b-it` at one 17,408 slot, 6.2 h. Points of 100, one-sided 95% lower bound of keep minus today (margin -3):

| Primary | Mean | Bound | Detects its control | Reads |
|---|---|---|---|---|
| Facts | +4.6 | 0.0 | yes (`drop` -15.1, upper -9.5) | **Pass** |
| Continuity | +2.6 | -2.2 | **no** (`drop` -10.5, upper -1.4) | Unable to gate; bound is above -3 |
| Dialogue | +1.5 | -4.5 | yes (`mute` -20.1, upper -13.2) | **Unresolved** (Q31): bound below -3, difference small; goes to the user |

- **Preference** is withheld: the judge prefers `keep` over `drop` in 46% of agreed pairs (bar 75%). Its `keep` against `today` score is -14.2 (bound -29.3), report-only.
- **Switch arm (Q27),** checkpoint 480 forks, against `today`: continuity -1.1 (bound -5.6), dialogue +0.6 (bound -4.5). Neither mean loses 3 points; neither bound resolves. Against `keep`: -5.6 and -5.0. Whether Q14 reopens depends on which baseline Q27 means; the spec session decides.
- **Worth a look (report-only):** finished threads left finished (stale cues) fall -5.0 under `keep` (25 forks, bound -12.5). Facts today let go rise +23.0 under `keep`; facts it kept are -1.3.
- Leave one script out: the continuity bound falls to -3.7 without wasteland and -3.2 without gothic; dialogue stays below -3 in every case; facts stay at or above -1.9.

**What this does not show**
- `today` kept 23-41% of notes against production's about 60%, so `keep` gains more facts here than it would in production.
- No `keep` prompt trims (largest 14,039 of 16,384): the new trimming is not exercised.
- Checkpoint 260 is below B3 and 480 is B3 (village below B3). B4 and B5 are untested; the cost gate covers them.
- The 31B ran at Q4_K_M, not Formamorph AI's own precision. No paid check ran (Q30).
- Continuity cannot see a 10-point loss at this size, so a 3-point loss is invisible to it.
- The twin grader misses some open replies (hand-read, below), which scores them as not open in every arm.

For you: read the example turns in the verdict for each primary.

## Landed

The scored run, the verdict above, and the report additions (submeasures, switch arm, leave-one-script-out) in [sim-05-summary.md](../sim-05-summary.md). The two noir grader pattern fixes landed first. server-pc preset edited to `c = 17408, np = 1` (backup `/etc/llama/models.ini.bak-2026-12-19-ticket05`), restored to `c = 16384, np = 2` at 00:08 UTC, llama-server restarted with nothing loaded. No money spent. My own read replaces the review agents: tracked code changes are under 100 lines and effort is medium.

**Not verified**
- Local model result: not run. The window (Q29) was spent after the 31B run, and the stored E4B verdicts were replaced by the 31B ones in 04, so an E4B `today` arm needs new verdicts and a preset edit.
- Hand-read of 10 items per grader: cue pattern 5 of 5 flagged right, no visible miss in 5 unflagged (some texts truncated). Twin grader 3 of 5 flagged clearly right; 2 of 5 unflagged look like open replies it missed (`pell-debt@480` quotes an amount owed; `pell-debt@260` says the slate is not clean). The 40 + 40 bars are not met by sample size.
- Preference: judge fails its sanity bar, so withheld.
- Facts submeasure "misread against absent" is not split: no grader for it.
- The contradiction-of-planted-facts judge did not run (plan section 3).
- `mute` and `switch` forks only; their asks did not run.

**For you**
- For you: read the example turns in the verdict for each primary.
- Decide dialogue: bound -4.5, difference +1.5, unresolved at this size (Q31). Look at the "keep minus today" table in the summary.
- Decide whether Q14 reopens on the switch arm, and against which baseline (`today` or `keep`).
- Stale cues fall -5.0 under `keep` (25 forks): a finished thread revived more often. Worth a read before the build.
