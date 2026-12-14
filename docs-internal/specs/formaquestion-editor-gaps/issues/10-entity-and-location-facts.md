# 10: Entity And Location Facts

Status: ready-for-agent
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

- [ ] Each fact above is on its page under its tab, with exact-text tests
- [ ] A starting item shows its count on the owner's page, and the item's page does not list its owners
- [ ] An empty list of starting items or pins reads as "none"
- [ ] The temporary skips for ticket 10 are gone
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
