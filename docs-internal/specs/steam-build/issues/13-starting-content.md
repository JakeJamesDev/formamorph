# 13: Set the Steam Starting Content

Status: ready-for-agent
Blocked by: 01 — Build the App From One Steam Switch
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment on copy: one new line in setup that players read.
Spec: `docs-internal/specs/steam-build/spec.md` ("Bundled worlds", "Setup, help and policy" and the built-in model list; Q3, Q28 and Q35)

## What to build

A new Steam player starts with the right worlds and models, and knows that AI writes the story.

- Valentines Survival is not in the Steam build. Its file stays in the repo for the other builds. The build scan also forbids its id and images.
- Open Chat still appears once the library holds a character.
- The Steam build has its own list of built-in models. No name or description advertises uncensored or adult output, and no license forbids commercial use. Check each license at its source.
- A PC with no suitable model gets no recommendation for the built-in engine. Setup still works.
- Setup shows one line that says AI writes the story.

## Acceptance criteria

- [ ] A Steam build offers six bundled worlds, and the packaged app holds no Valentines text or image. The scan fails when it is put back.
- [ ] Each model in the Steam list has a checked license, named in the landing message with its source.
- [ ] A test covers a PC that suits no model: no recommendation, and setup can finish.
- [ ] Setup shows the AI line in every interface language.
- [ ] Other builds keep their worlds and models.

For you: approve the AI line.
