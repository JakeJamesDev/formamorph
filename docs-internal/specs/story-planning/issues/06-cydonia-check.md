# 06: Cydonia Check

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: It reruns finished probe code on a second model, under a bar that is already set.

## What to build

The winner from ticket 05, Thinking off and today's Planning run on Cydonia 24B locally (Q22). If ticket 05 names no winner, this ticket does not start.

- **Window.** The run uses the user's GPU. Ask for a window, with the expected time, before you load or call the local model. Check which models are loaded first, because a second loaded model slows the run. Do not unload a model that you did not load.
- **Run.** The fixed single turns, with fixed seeds, scored as in ticket 04. A smoke run on five turns comes first and gives the time estimate.
- **Format failures.** Report them first. Small models fail here first.
- **Result.** Say whether the winner also holds here, under the numbers in the spec. If it does not, say which score fails and give examples. Do not tune the prompt to this model.

## Acceptance criteria

- [ ] The user agreed to the window before the first local call.
- [ ] The smoke run passed before the full run, with its time per turn.
- [ ] The report gives every single-turn score for the three arms, beside the cloud numbers.
- [ ] The report says whether the winner holds on both models.
- [ ] The run opens in the Probe Viewer, and the result goes to the spec session in the landing message.
