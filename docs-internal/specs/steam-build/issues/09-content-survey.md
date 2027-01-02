# 09: Write the Content Survey and Review Notes

Status: ready-for-agent
Blocked by: 04 — Measure the Content Rule
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy: Valve reads it, and each sentence must be true.
Spec: `docs-internal/specs/steam-build/spec.md` ("Order of work", step 2, and "Risks"; Q20, Q33 and Q41)

## What to build

The owner can submit the store page with survey answers that are true.

- Rewrite the survey draft in the Steam page notes. It describes the build we will ship, with the measured results of the content rule.
- Mark each sentence as measured, built or planned, with the ticket that builds it. Ticket 25 checks each one against the uploaded build.
- It covers live AI text, the player's own AI and image services, the content rule, safe image tags, and Workshop reports within one working day.
- It says that we control only what we send, so a player's own model can ignore the rule.
- The review notes explain that the 18+ check comes from the AI provider's terms, not from the content. They tell the reviewer how to reach Formamorph AI.
- Draft the store page line that says Formamorph AI is for players aged 18 or older, and that younger players can use the built-in engine or their own AI service.

Use Valve's public pages only. Put no partner-site text in the repo.

## Acceptance criteria

- [ ] Each survey sentence has a mark and its source.
- [ ] No sentence says more than the results of ticket 04 show.
- [ ] The review notes and the store line exist, and the owner can paste them.

For you: approve the survey, the review notes and the store line, then submit them.
