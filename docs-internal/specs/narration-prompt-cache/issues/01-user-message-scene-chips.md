# 01: Scene Chips in the Narration User Message

Status: ready-for-agent
Blocked by: locked-prompt-chips/07 — Narration Message Chips; locked-prompt-chips/09 — Test Your Messages in Every Thinking Mode
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: it changes the shared rendering path of the narration request, the dictionary scan and the Request Anatomy sidecar together, with three thinking modes to keep apart.

## What to build

An author can place any prompt chip in the narration User Message, not only `<PLAYER ACTION>`. The chip renders the same value, header, format and affixes as in the System Prompt. The dictionary fires on chips in either template. Request Anatomy labels those chips as Context Runs and the prose as an Authored Run. In Plan and Inline modes, the User Message's scene chips render as a context block before the action, the mode directives stay last, and the authored prose stays out as today. The default templates do not change in this ticket, so a turn with the defaults sends the same bytes as before.

This ticket also owns the shared test helper that later tickets use. Given the recorded narration requests of consecutive turns, it reports how much of turn N+1's request starts with turn N's, and where the first difference is.

## Acceptance criteria

- [ ] A User Message with location, stats, entities, inventory and both dictionary chips renders each chip with the same value as the same chip in the System Prompt.
- [ ] A dictionary entry fires on a keyword that only a User Message chip contains, in both lore positions.
- [ ] Request Anatomy for a turn with User Message chips tiles the message exactly, with chips as Context Runs and prose as an Authored Run.
- [ ] In Plan and Inline modes, the scene context sits after history and before the mode directives, and no authored User Message prose is sent.
- [ ] With the default templates, the recorded narration request of the parity fixture is byte-identical to before.
- [ ] The prefix helper exists with its own test, including a case where the first difference is in history.
- [ ] The prompt docs that list where chips work name the narration User Message.
