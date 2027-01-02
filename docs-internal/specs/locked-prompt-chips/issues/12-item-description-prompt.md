# 12: Item Description Prompt

Status: ready-for-agent
Blocked by: 02 — Accept Three New Request Types on the Server; 08 — Planning User Messages
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk: it moves a request to a new type and copies stored options.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Helper prompts", "Placement in presets that exist"; Q14, Q19, Q22 and Q28)

## What to build

The prompt that describes a new item in play gets its own editor in Settings, under Trackers.

- It has a system prompt and a user message. The message holds the narration chip and a new Item chip. Both are part of the Prompt Preset.
- It sends as `itemDescription`, no longer as Inventory. The new type joins every list of request types, options and labels.
- It has the options that other prompts have: endpoint, samplers, reasoning and Max Output. It ships with Inventory's sampler pins and its own 80-token limit.
- In presets that exist, it starts with a copy of Inventory's options: samplers, reasoning, budget, output limit and endpoint. The copy runs once, as a placement step.
- The placement steps are in `STEPS` in `src/lib/lockedChips.ts`. They hold chips only today, so this step needs its own kind. Preset format 3 covers it while format 3 is unreleased.
- An empty system prompt turns it off. New items then get no written description, and no request is sent.
- It has a Request Anatomy like the other prompts.
- The default text is the same in every built-in preset and is not restyled.

This ticket sets how a prompt is added to the preset for a helper. Ticket 13 follows it. Update the wiki page on prompts. Remind the user of the preset file change in the landing message.

## Acceptance criteria

- [ ] With default settings, the request equals the recorded one, apart from its type.
- [ ] A preset with an Inventory endpoint and options sends item descriptions with the same ones after the update.
- [ ] That check has its own test. The recording from ticket 01 does not hold samplers, reasoning or endpoint.
- [ ] A later change to Inventory's options does not change item descriptions.
- [ ] The copied endpoint never appears in an exported or shared preset.
- [ ] An empty prompt sends no request, and the new item is still added.
- [ ] The text and options survive an export and an import.
- [ ] The cost breakdown names item descriptions.

For you: read the new prompt's label and hint in Settings, under Trackers.
