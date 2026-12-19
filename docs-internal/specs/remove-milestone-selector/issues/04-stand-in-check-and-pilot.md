# 04: Stand-In Check and Pilot

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: runs the committed plan on existing harness code; no prompt, save or world change.

## What to build

Proof that server-pc stands in for Formamorph AI, that every primary measure can see a loss, and the sample sizes for 05 (spec: Simulation on server-pc; Q26).

- Read `/models` first and ask the user before switching a model another session holds. Edit server-pc's preset so the Formamorph AI model gets one 16K slot for the run; restore it after and record both edits.
- The probe runs in hosted mode, so the hosted window fit and refit path run.
- Check the stand-in bars: per-request context ≥ 16K plus the output cap; today's arm keeps within the plan's distance of 01's keep rate.
- Pilot every arm on every script. Each primary measure must detect the positive control; a primary that does not counts as unable to gate, and the spec session hears it before 05.
- The user rates the blind sample; compute judge-user agreement against the plan's bar.
- Set 05's sample sizes from the pilot with the plan's allowance. Pilot runs never count toward the result.

## Acceptance criteria

- [x] Preset edit and restore recorded; per-request context measured: slot 17,408 from `/props`, largest prompt 13,637 tokens, no refit; edit and restore in [pilot-04.md](../pilot-04.md)
- [x] Keep rate of today's arm against the bar: kept 23-41% on all four scripts, outside 0.5-0.8; the spec session ruled the miss does not void the verdict
- [x] Each primary's positive-control detection reported: dialogue yes; facts and continuity not at pilot size ([pilot-04.md](../pilot-04.md))
- [x] Judge-user agreement against the bar, and preference marked gating or report-only: no user sample (Q30), preference is report-only; the judge also fails the 75% `drop` sanity bar
- [ ] 05's sample sizes and GPU hours, sent to the spec session: in the landing message after the landing (`R = 4`, 3.9 h)

For you: rate the blind preference sample in the tool the plan names.

## Landed

The four 31B verdict files (real verdicts, 37 min, 0 malformed), the probe, report and stats tools, and the noir pilot. Results, sample sizes and the preset edit are in [pilot-04.md](../pilot-04.md). Kept shares at 260 / 480: noir 40 / 41%, wasteland 40 / 36%, village 28 / 23%, gothic 37 / 38%. Bands: 260 below B3 on all four; 480 B3 (village below B3). GPU time: 37 min verdicts + 18 min pilot. My own read replaces the review agents: tracked changes are under 100 lines, effort is medium.

**Not verified**
- Facts and continuity did not detect `drop` at pilot size (-10.9, upper bound -1.1; -16.7, upper bound +4.2). They count as unable to gate until 05 shows detection at full size.
- The judge fails its sanity bar (`keep` preferred in 50% of agreed `drop` pairs, bar 75%); preference stays withheld.
- Grader hand-read covers 10 items per measure, so the 40 + 40 bars are not met by sample size. One false positive in each grader (`walter-ruling` `/accident/`, `pell-debt@260`).
- `keep` never trims at these checkpoints (largest prompt 13,637 of 16,384), so the new trimming is not exercised.
- `today-b` and `switch` ran in unit tests only, not on the GPU.
- The keep-rate and band bar moved out of `memory-long.test.ts` into the report by Q32; the test keeps the integrity checks.
- The filler strip finds no filler on the real scripts: the fillers have no comma, and noir's one hit is its own text. No cue action carries filler today. Prefix actions are not stripped.
- The sample-size scaling has no variance allowance for one script; the repeat factor R^1/4 is my assumption.
- The refit loop is the probe's own, not `budgetFit`; it never fired.
- Continuity counts a `recall` cue that goes unmentioned as a miss, so natural recall feeds the gate. The judge sees no story, only the world and the action.
- Fork count per arm is 86 here against 74 in the plan: twins count at both checkpoints.
- The `mute` arm also ran the fact questions in the pilot (about 0.1 h wasted).
- Review fixes: pair rows carry their checkpoint, half-set and mute draw per id, only the fit accepts an overflow reply, and the A/A interval uses the plan's bounds.
- Scripted turns use their authored note as narration; production narrations are longer.
- The spec session gets the sample sizes by message after landing.

**For you**
- Rate the blind preference sample in the tool the plan names (Q30 drops this: no user sample).
- Approve `R = 4` (3.9 h for 05) and the two grader pattern fixes before 05 starts.
