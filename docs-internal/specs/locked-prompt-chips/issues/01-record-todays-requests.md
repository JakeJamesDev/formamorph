# 01: Record Today's Requests

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: it adds tests and a recording, and changes no app code. The turn plan parity suite and its recorder are the example.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Testing Decisions", seam 1)

## What to build

Later tickets move text from the code into the prompts. This ticket records what the app sends before that, so that each later ticket can prove that the requests stay the same.

- Build each request with the code as it is now. Save the whole request: every message, and the JSON shape where there is one.
- Cover every built-in preset in every thinking mode.
- Cover each turn request in its JSON form and its plain-text form.
- Cover turns with and without items that move stats, equipment slots, Skills, Skill outcomes, a `[bracket]` direction, listed actions and held effects. Vary one option at a time, not every combination.
- Include Planning, Director, Character, Storyboard and Diary, and the item description request. Include the World Editor's summary, description and image tag requests, for a character and a place.
- Include one custom preset with an empty Stat Pick, Item Pick and Stat Updates prompt, and one with an empty Inventory and Skill Updates prompt. Include a custom preset with a blank Actions and Effects message.
- Compare whole strings. A difference names the request, the preset, the mode and the first place that differs.
- Keep the recorded files small: store a text that repeats once.
- The suite has an end condition in its header: remove it after the release that ships the chips.

## Acceptance criteria

- [ ] The recording is made from the unchanged app code, and the suite is green against it.
- [ ] The suite fails when one character changes in any added text: a reply format, a note, the Skills block, the Inline plan or the plan introduction.
- [ ] Each request type that the spec names has at least one recorded case. A list in the suite names them, and a missing one fails.
- [ ] One command records the cases again, and it says which cases changed.
