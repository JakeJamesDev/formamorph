# 03: Hidden in the Story

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: default. The spec settles the rules, the turn pipeline tests check them, and no prompt text changes.

## What to build

The player brings a hidden entity back by naming it in an action. Narration can't.

- When the player sends an action, the hidden entities it names are shown before the turn's requests are built, so the same turn treats them as here. Use the app's existing name matching for player actions, which ignores case. An unmet entity matches by the label its row shows.
- A failed or canceled turn restores the hides it started with. A reroll sends the same action, so it shows the same entities.
- Narration can neither call a hidden entity over nor start its follow, the same refusal an Away row gives. It gets no location request.
- Narration that names a hidden entity leaves the hide on and does not record the entity as taking part in that turn.
- Keep the docs that 01 wrote true. Changelog fragment with the topic 01 used.
- Use the `probe` skill to measure how often narration brings back a hidden entity that appeared in recent story text: cloud default, 5–12 runs per arm, with the same scene and nobody hidden as the in-batch control. Change no prompt text. Send the numbers to the spec session, which brings them to the user.

Spec: Q2, D3; "The position engine" (refusals), "Ending a hide", "Probe".

## Acceptance criteria

- [ ] An action that names a hidden entity ends the hide, and that turn's narration request lists the entity as here
- [ ] Lowercase names match, and an unmet entity matches by its shown label
- [ ] A failed and a canceled turn restore the hide
- [ ] Narration that names a hidden entity leaves it hidden and records no participant; showing it afterward keeps its row in Also Here
- [ ] A narration pull and a narration follow are refused for a hidden entity, and it gets no location request
- [ ] The probe numbers for both arms are in the ticket
