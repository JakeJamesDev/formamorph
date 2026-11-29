# 07: Narrator Sees Effects

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: `docs-internal/specs/effects/spec.md` (Narrator context, Q14)

Model rationale: a prompt change; it needs probe numbers with in-batch controls on the cloud model.

## What to build

Each Effect has a tell-narrator switch. The narrator gets, for the player and each entity in scene, the active Effects with the switch on: name plus description. Hidden does not change this, so the AI can hint at a curse the player cannot see.

## Acceptance criteria

- [x] The editor has a tell-narrator switch per Effect, on by default. ("Tell the AI": EffectsEditor test "tells the AI by default…"; DOM read on the dev route shows it checked.)
- [x] The narration request carries switched-on Effects for the player and in-scene entities only; a test shows an out-of-scene entity's Effects left out and a Hidden, told Effect included. (GameViewer.effects "the narrator and Effects": an entity here but not In Scene and one elsewhere left out, an untold Effect left out, a Hidden one marked; plus effectsContext.test.ts. Each guard reinstated and seen red.)
- [x] Probe numbers (cloud default endpoint, in-batch control) show the narrator mentions a told Effect more often than the control, with no rise in mentions of untold Effects. (effects-chip-probe.cli.ts, 16 runs per arm: player fever 8/48 vs 0/48, Δ 0.17 [0.06, 0.27]; Hidden curse's sign 19/48 vs 6/48, Δ 0.27 [0.10, 0.44]; curse named outright 0/48 both; untold Effect 0/48 both.)
- [x] Changelog fragment written. (`docs-internal/changelog.d/effects-07.md`)

## Landed

**Not verified**

- Nothing: every criterion is verified. The R15 copy-face mark is built after rebasing onto ticket 02: an Effect reads as unknown to the player when every copy goes by a hidden or unidentified item face (effectsContext.test.ts). The probe numbers predate that rebase; the face mark only adds text where 02's copies carry a face.

**For you**

- For you: read a few turns with a poisoned companion and judge whether the mentions feel natural.
- The Effects chip's Prepend wording was picked by probe from three wordings: read it in the narration prompt (Settings → Prompts) and judge its tone.
