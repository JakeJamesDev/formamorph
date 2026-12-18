# 04: Stand-In Check and Pilot

Status: ready-for-agent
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

- [ ] Preset edit and restore recorded; per-request context measured
- [ ] Keep rate of today's arm against the bar
- [ ] Each primary's positive-control detection reported
- [ ] Judge-user agreement against the bar, and preference marked gating or report-only
- [ ] 05's sample sizes and GPU hours, sent to the spec session

For you: rate the blind preference sample in the tool the plan names.
