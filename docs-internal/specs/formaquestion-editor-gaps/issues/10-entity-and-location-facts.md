# 10: Entity And Location Facts

Status: ready-for-human
Blocked by: 07, 09
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. Many fields, but each has a clear source and an exact-text test.

## What to build

An author asks about an entity's or a location's whole setup.

- **Entity:** Stranger Name and Stranger Description, relationships, Avatar pick, persona role, body, starting items with counts, when it shows on the map, linked traits and stats with their changes, and openings.
- **Location:** sheltered, starting items with counts, Placeholder pins and openings.
- **Own and Linked** stats and traits are told apart.
- **Openings** show text, kind, time, weather and weight. This ticket owns the opening lines and the pin lines. Tickets 11, 12, 13 and 14 reuse or match them.

Spec: Q7; New pages (no page of their own); stories 17, 21 to 24, 26, 27.

## Acceptance criteria

- [x] Each fact above is on its page under its tab, with exact-text tests. `ownerFacts.test.ts` and `tablePages.test.ts`
- [x] A starting item shows its count on the owner's page, and the item's page does not list its owners. `ownerFacts.test.ts`, "the starting items on an owner’s page"
- [x] An empty list of starting items or pins reads as "none". The location snapshot in `tablePages.test.ts` and the pins test in `ownerFacts.test.ts`
- [x] The temporary skips for ticket 10 are gone. `GapTicket` no longer holds `'10'` or `'07'`, and typecheck passes
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask

## Landed

**For the next tickets**

- Pin lines: `pinsText(pins, page)` and `pinLine(pin, page)` in `worldKinds/pinLines.ts`. Starting item lines: `startingItemsText(where, page)` in `worldKinds/startingItems.ts`. Opening blocks: `openingsText(owner, showSelf, page)` in `worldKinds/openingFields.ts`. The world's own openings can use it with `showSelf` false.
- Ticket 11: `linkFields.ts` prints only "changed: Descriptors", "Morph Bindings" and "Color Bindings" on a link, with `temporarySkip('11', …)` for their content. A link's AI limits print the editor's labels ("Don't Increase: on"), so the stat page should use the same words.
- Ticket 14: `placements` is a compared slice now. The player's own starting items wait for the Equipment page.
- Blank Locked Text is settled with the spec session: a location with its own Unlocked rows says "while only Old Mill is locked".

**Not verified**

- No live AI answered from the new lines. The tests read the page text and the request body only.
- A lock two levels up with a text, under a nearer lock with none, shows in play. The page prints nothing for it, as the ruled line names only the nearest lock.

**For you**

- In the World Editor, open an entity with linked traits and openings. Ask Formaquestion "Why does one opening start more often?" and "What does this link change?". Judge whether the answers match the tabs.
