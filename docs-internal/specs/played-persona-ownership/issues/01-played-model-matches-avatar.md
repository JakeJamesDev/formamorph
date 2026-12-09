# 01: Played Model Matches The Avatar

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet: named in-repo example (the played VRM Avatar's `playedLook` path, landed in ee7d774ae); the result is a resolved slider map a unit test checks.

## What to build

A played persona's non-VRM 3D model (GLB/FBX) wears the same look as the played VRM Avatar (Q1): the global stats, each played entity's own stats, and the player's trait slider pins. This holds in the entity view and in the entity window. Non-played entities keep reading their own stats and own traits (avatar-look-bindings Q6, Q19).

- Build the played look once and share it between the VRM Avatar and the model lane; don't recompute it per view.
- Changelog: one 👤 Fixed fragment, In Game surface.

## Acceptance criteria

- [x] A played persona's GLB/FBX model moves for a bound global stat, a bound stat it owns, and a trait pin; a test drives each case through the shared look. (`useEntityStatMorphs.test.tsx`, "the played model")
- [x] A non-played entity's model still reads only its own stats and pins; a test covers it. ("a non-played entity")
- [x] The entity view and the entity window read the same look for the played persona. (Both call `useEntityStatMorphs(…, played)` with the `playedId` rule the Avatar uses; the test covers the You row and the persona.)
- [x] Each new test fails with the fix reverted. (Reverted `useViewLook`: the 4 played cases failed, the non-played case stayed green.)

## Landed

**Not verified**
- The entity view and entity window wiring (`GamePanels.tsx`, `EntityModal.tsx`) has no DOM test. Both modal tests mock the hook.

**For you**
- Play a persona with a GLB model and a bound global stat: the entity view and the entity window show the same slider movement.
- Under a library persona, the Custom Persona entity opened on its own keeps its own look, as its VRM Avatar does.
