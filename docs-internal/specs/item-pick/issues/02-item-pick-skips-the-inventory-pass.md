# 02: Item Pick Skips the Inventory Pass on Idle Turns

Status: ready-for-human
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

- [x] Through the turn runner with a fake request adapter: an empty pick sends no Inventory request; a pick with entries sends the shipped Inventory request; an unreadable reply sends it; a failed pick call sends it; Inventory pass not due sends no pick request; a text-pass endpoint sends no pick request and the text Inventory pass. Concurrent and serial. *`itemPick.test.ts`: every case runs with Concurrent Requests on and off, plus a batch test where only the Inventory request waits on a held pick.*
- [x] The pick prompt appears in the prompt settings, and an edit to it reaches the pick request. *`turnReads.test.ts`: an edited setting reaches `turnPrompts`; `itemPick.test.ts`: edited prompts reach the request. The tab is registered in the Trackers group and the dev-route reference; not opened in a browser.*
- [x] Probe numbers on the 81 cases for the app's wording: P(skip) on the 31B, then sampled on the 31B (3 runs) and the cloud default (5+ runs), with today's Inventory pass in the same batch. Changed turns let through, idle turns skipped, tokens per turn with the pick counted. Sent to the spec session for Further Notes. *84 cases (42 changed, 40 idle, 2 either): the 81 plus 3 lose/change-only cases from ruling 1. Numbers under Landed.*
- [x] End to end on the hosted 31B through `npm run live:hosted-ai` (testing key only): no changed turn lost against the full pass, and tokens per turn below today's (spec Q3). *3 runs: 126/126 changed turns let through, none lost; 2214 → 1894 tokens per turn (86%).*
- [x] Changelog fragment and the prompt-settings docs updated. The prompt preset gains the two pick prompts: name the export-shape change in the landing. *`docs-internal/changelog.d/item-pick-02.md`, `docs/Prompts.md`; the preset change is under Landed.*

For you: play a few idle turns and a few item turns on Formamorph AI and check the AI context line shows Item Pick and, on idle turns, no Inventory call.

## Landed

- **Deed check (ruling 1):** "broke or destroyed" lost on P(skip), 31B, 84 cases. With it: 42.0/42 changed let through, 36.0/40 idle skipped. Without it: 42.0/42 and 37.0/40. It regressed `emberwatch-q-haggle` (P(skip) 1.00 → 0.00), so it is not shipped. The 3 new cases scored P(skip) ≈ 0 either way.

| Run | Arm | Changed let through | Idle skipped | Unreadable | Tokens per turn |
|---|---|---|---|---|---|
| 31B sampled, 3 runs | full | 126/126 | 105/120 | 0 | 2248 |
| | pick | 126/126 | 111/120 | 3 | 1952 (87%) |
| Cloud default, 5 runs | full | 202/210 | 184/200 | 0 | 2260 |
| | pick | 210/210 | 148/200 | 2 | 2170 (96%) |
| Hosted 31B, 3 runs | full | 126/126 | 116/120 | 0 | 2214 |
| | pick | 126/126 | 113/120 | 3 | 1894 (86%) |

- No run lost a changed turn that the full pass caught. The full pass itself missed 8 changed cloud turns that the pick let through.
- **Export shape (additive):** the prompt preset gains `itemPickPrompt` and `itemPickUserPrompt`, and the per-prompt maps gain `itemPick` keys. An older reader drops them with its usual warning.
- **Rename (ruling 4):** the Inventory prompt reads **Inventory Updates** in settings, the status label, the request line hint, the breakdown row and the docs.

**Not verified**

- Every criterion is ticked. The Item Pick tab was not opened in a browser, and no real playthrough ran on Formamorph AI.

**For you**

- play a few idle turns and a few item turns on Formamorph AI and check the AI context line shows Item Pick and, on idle turns, no Inventory call.
