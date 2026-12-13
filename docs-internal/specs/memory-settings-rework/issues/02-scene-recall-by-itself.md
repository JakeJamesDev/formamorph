# 02: Scene Recall by Itself

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: it carries over stored settings, and it changes what the narration request holds.

## What to build

Spec: "Scene Recall" and the Scene Recall rows of "Stored settings"; rulings Q3, Q6, Q10, Q26. Scene Recall works with Semantic Memory off. It needs the model and Memory Summaries.

- Turning it on downloads the model in its own row. With Memory Summaries off, the row is disabled and its description line says why.
- It searches all kept memories older than the verbatim turns, also those that the present cap or the space leaves out. Let-go memories stay out.
- Scenes are chosen and their space is reserved before memories are trimmed. The budget stays a quarter of the available context, less what the protected memories need.
- A recalled turn leaves the memories before the cap applies, so it appears once and does not count toward it.
- The minimum, margin, near-duplicate guard, two-scene maximum and cooldown do not change.
- The Recall prompt line shows when Memory Summaries and Scene Recall are on.
- The setting gets a new key. An install without it starts on only if Scene Recall, Semantic Memory and Memory Summaries are all stored as on.

## Acceptance criteria

- [ ] With every other semantic setting off, an action about an old scene puts that scene in the narration request.
- [ ] The same holds for a memory that the cap left out, and for a memory that the space left out.
- [ ] A let-go memory is never recalled.
- [ ] In a full context, the scene goes in and memories leave. The opening and the newest two stay, and the request stays within its budget.
- [ ] A scene too large for the space is skipped for a smaller one.
- [ ] A recalled turn is not also in the recap, and the recap still holds as many memories as the cap allows.
- [ ] With Scene Recall off, the request is byte-equal to the one before this ticket.
- [ ] Each stored state in the spec's table gives its result, through real stored keys.
- [ ] Each guard fails a named test when its bug is put back.
- [ ] The guide pages, help topics and prompt pages that tie Scene Recall to Semantic Memory are corrected.
- [ ] Changelog fragment.
