# 02: Item Pick Skips the Inventory Pass on Idle Turns

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: adds new prompt text and a new pass that gates the Inventory pass in the turn runner; only probe numbers can judge it.

## What to build

A turn that moves no item and no money sends no Inventory pass. After the narration, Item Pick reads the player action and the narration and lists each change as who did what to which item (spec Q5). An empty list marks the Inventory pass not due for that turn. Every other outcome (entries, an unreadable reply, a failed call) sends today's Inventory pass unchanged (spec Q1, Q2).

- Item Pick is due exactly when the Inventory pass is due and runs as a schema request. An endpoint whose Inventory pass runs as text gets no pick.
- The reply schema, deed list and starting wording are the spec's (Implementation Decisions; Wording review). The wording starts from the probe's verb-act text.
- Its own request type with its own sampler and reasoning rows; its endpoint follows the Inventory endpoint. An editable system and user prompt in the Trackers group beside Inventory, the format line out of the author's reach. Request-line glyph, request status label, and the hosted breakdown's inventory group (spec Q6).
- With Concurrent Requests on, only the Inventory pass waits for the pick. A re-roll that sends the Inventory pass runs the pick first.
- The scratch probe and the P(skip) scorer move into the probe harness and read the app's prompt, not a copy. The case file stays untracked (private and community worlds).

## Acceptance criteria

- [ ] Through the turn runner with a fake request adapter: an empty pick sends no Inventory request; a pick with entries sends the shipped Inventory request; an unreadable reply sends it; a failed pick call sends it; Inventory pass not due sends no pick request; a text-pass endpoint sends no pick request and the text Inventory pass. Concurrent and serial.
- [ ] The pick prompt appears in the prompt settings, and an edit to it reaches the pick request.
- [ ] Probe numbers on the 81 cases for the app's wording: P(skip) on the 31B, then sampled on the 31B (3 runs) and the cloud default (5+ runs), with today's Inventory pass in the same batch. Changed turns let through, idle turns skipped, tokens per turn with the pick counted. Sent to the spec session for Further Notes.
- [ ] End to end on the hosted 31B through `npm run live:hosted-ai` (testing key only): no changed turn lost against the full pass, and tokens per turn below today's (spec Q3).
- [ ] Changelog fragment and the prompt-settings docs updated. The prompt preset gains the two pick prompts: name the export-shape change in the landing.

For you: play a few idle turns and a few item turns on Formamorph AI and check the AI context line shows Item Pick and, on idle turns, no Inventory call.
