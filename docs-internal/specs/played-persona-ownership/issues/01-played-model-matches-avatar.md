# 01: Played Model Matches The Avatar

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet: named in-repo example (the played VRM Avatar's `playedLook` path, landed in ee7d774ae); the result is a resolved slider map a unit test checks.

## What to build

A played persona's non-VRM 3D model (GLB/FBX) wears the same look as the played VRM Avatar (Q1): the global stats, each played entity's own stats, and the player's trait slider pins. This holds in the entity view and in the entity window. Non-played entities keep reading their own stats and own traits (avatar-look-bindings Q6, Q19).

- Build the played look once and share it between the VRM Avatar and the model lane; don't recompute it per view.
- Changelog: one 👤 Fixed fragment, In Game surface.

## Acceptance criteria

- [ ] A played persona's GLB/FBX model moves for a bound global stat, a bound stat it owns, and a trait pin; a test drives each case through the shared look.
- [ ] A non-played entity's model still reads only its own stats and pins; a test covers it.
- [ ] The entity view and the entity window read the same look for the played persona.
- [ ] Each new test fails with the fix reverted.
