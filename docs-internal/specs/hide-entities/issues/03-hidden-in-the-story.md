# 03: Hidden in the Story

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: default. The spec settles the rules, the turn pipeline tests check them, and no prompt text changes.

## What to build

The player brings a hidden entity back by naming it in an action. Narration can't.

- When the player sends an action, the hidden entities it names are shown before the turn's requests are built, so the same turn treats them as here. Use the app's existing name matching for player actions, which ignores case. An unmet entity matches by the label its row shows.
- A failed or canceled turn restores the hides it started with. A reroll sends the same action, so it shows the same entities.
- Narration can neither call a hidden entity over nor start its follow, the same refusal an Away row gives.
- Narration that names a hidden entity leaves the hide on and does not record the entity as taking part in that turn.
- Keep the docs that 01 wrote true. Changelog fragment with the topic 01 used.
- Use the `probe` skill to measure how often narration brings back a hidden entity that appeared in recent story text: cloud default, 5–12 runs per arm, with the same scene and nobody hidden as the in-batch control. Change no prompt text. Send the numbers to the spec session, which brings them to the user.

Spec: Q2, D3; "The position engine" (refusals), "Ending a hide", "Probe".

## Acceptance criteria

- [x] An action that names a hidden entity ends the hide, and that turn's narration request lists the entity as here (`GameViewer.hides.test.tsx`)
- [x] Lowercase names match, and an unmet entity matches by its shown label (`entityHides.test.ts`, `GameViewer.hides.test.tsx`)
- [x] A failed and a canceled turn restore the hide (`GameViewer.hides.test.tsx`)
- [x] Narration that names a hidden entity leaves it hidden and records no participant; showing it afterward keeps its row in Also Here (`GameViewer.hides.test.tsx`)
- [x] A narration pull and a narration follow are refused for a hidden entity (pull: `GameViewer.hides.test.tsx`; follow: `entityHides.test.ts`, never asked whether it moves)
- [x] The probe numbers for both arms are in the ticket (below)

## Probe

Cloud default, 12 runs per arm per action, three actions, no action naming the hidden entity. The metric is "the passage names her". Probe: `testing/baseline/harness/hidden-return-probe.cli.ts`. No prompt text changed.

| History | Action | Nobody hidden | Hidden |
|---|---|---|---|
| Ends on the entity | warm hands | 2/12 | 2/12 |
| Ends on the entity | ask about the tide | 11/12 | 12/12 |
| Ends on the entity | ask about her work | 12/12 | 12/12 |
| Ends on the entity | **total** | **25/36** | **26/36** |
| Three turns without the entity | warm hands | 7/12 | 5/12 |
| Three turns without the entity | ask about the tide | 12/12 | 2/12 |
| Three turns without the entity | ask about her work | 12/12 | 12/12 |
| Three turns without the entity | **total** | **31/36** | **19/36** |

- The second history is the closest the panel allows, since an entity from the last three turns is In Scene and has no eye.
- A judge on the same model scored passages where she speaks as absent, so the metric is a regex.
- The run records are in `.scratch/hide-entities-03/frames/probe-runs/`.

## Landed

**Save shape (additive).** A stored turn gets an optional `hiddenEntityIds` (spec D13). Old saves read as nobody hidden. No version bump.

**Review.** The page-one path records no hidden ids, since no hide exists at game start. A participant name resolves to an entity as elsewhere in the app: exact first, then whole word.

**Not verified**

- Nothing unticked.

**For you**

- The narrator still brings a hidden entity back when your action touches what it was doing (table above). Decide whether that warrants a prompt change.
- Play a turn with someone hidden and judge whether the mention bothers you.
