# 19: Page Gaps

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet, because no named risk. Each gap has a known cause, and a test or a typecheck shows each fix.

## What to build

Three gaps from tickets 11, 13 and 14 close before the final AI test.

- **What uses a trait cannot go stale (Q12):** the trait page's "used by" list has its own list of the places that hold Conditions. Today, a new place fails only its own field table, and the trait page leaves it out in silence. After this ticket, a new place that holds Conditions, or a new kind of row that can give a trait, fails a gate until the list covers it or skips it with a reason.
- **Linked rows in the name lists:** with nothing open on the Stats or Traits tab, the list also names each row that an entity links, as "Courage (Mara, linked)". A linked group names each stat or trait that it brings, as the tab shows them.
- **Rebuild speed:** the check that marks a Preset's rows "(can't apply)" adds about 12 ms to a World Index rebuild for each Preset of four values on the largest bundled world. Two or more Presets there pass the 50 ms limit. Make the cost small. The marks stay correct, and they come from the editor's own check.
- **Rebuild test:** the test fails when other gates load the machine. It must fail for slow code and not for a busy machine. The 50 ms limit stays.

Spec: Q12, Q9; It cannot go stale; No open item; Freshness; Further Notes.

## Acceptance criteria

- [ ] A new field that holds Conditions on an authored type fails a gate until the trait "used by" list covers it, proved once. The same for a new kind of row that gives a trait
- [ ] The "used by" text of every existing case does not change
- [ ] The Stats and Traits name lists hold each linked row with its entity, for a linked item and a linked group, in exact-text tests
- [ ] The largest bundled world with three added Presets of four values each rebuilds under 50 ms with no other load. The ticket holds the numbers before and after
- [ ] The Preset page's text does not change, with rows that can and cannot apply
- [ ] The rebuild test passes beside a full gate run, and fails once when the rebuild is made slow on purpose
- [ ] A changelog fragment with the topic Formaquestion says what an author can now ask
