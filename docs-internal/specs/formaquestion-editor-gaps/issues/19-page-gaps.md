# 19: Page Gaps

Status: ready-for-human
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

- [x] A new field that holds Conditions on an authored type fails a gate until the trait "used by" list covers it, proved once. The same for a new kind of row that gives a trait (`traitUsers.test.ts`: a type walk over `World`. A new Condition field and a new `traitId` row on `GameLocation` failed typecheck there)
- [x] The "used by" text of every existing case does not change (`statTraitFacts` and `traitUsers` tests pass. Map Background Visibility rules add a line that was missing)
- [x] The Stats and Traits name lists hold each linked row with its entity, for a linked item and a linked group, in exact-text tests (`tabList.test.ts`, "the rows an entity links")
- [x] The largest bundled world with three added Presets of four values each rebuilds under 50 ms with no other load. The ticket holds the numbers before and after (numbers below)
- [x] The Preset page's text does not change, with rows that can and cannot apply (`tablePages.test.ts`, the Preset page with "(can't apply)" rows)
- [x] The rebuild test passes beside a full gate run, and fails once when the rebuild is made slow on purpose (passed in the gate run. With a 60 ms delay in the build it failed at 83.6 ms)
- [x] A changelog fragment with the topic Formaquestion says what an author can now ask (`19-page-gaps.md`)

## Landed

**Rebuild numbers** (`emberwatch`, three added Presets of four values, this machine, no other load)

| | Preset check, three Presets | Rebuild, fastest | Rebuild, median |
|---|---|---|---|
| Before | 7.9 to 10.0 ms | 27.3 ms | 28.9 to 36.5 ms |
| After | 4.3 to 4.6 ms | 23.1 to 24.4 ms | 25.1 to 26.5 ms |

**For the next tickets**

- A new place that names a trait by `traitId`, `traitIds`, `originalId` or Requirement Rows needs an entry in `PLACES` in `traitUsers.test.ts`. A field with another name is not found.
- The trait page now lists **Map Background** Visibility rules. The editor offers them and the list left them out.
- The rebuild test adds the three Presets and passes on one run under 50 ms. A median over 50 ms can pass.
- The setup gate input is now kept per world, persona and Option values (`keptPerSetup` in `entryDraft.ts`). The game's setup screen uses it too.
- Linked rows follow the tab's own order, after the tab's pages.
- Not changed: the Preset check passes `worldOverview`, not `overview`, to the setup, so a Condition on the start time or weather reads no value there.

**Not verified**

- No live AI answered from the new lines.

**For you**

- With nothing open on **Stats**, ask Formaquestion "What stats do I have?". Judge whether the answer tells your own stats from the linked ones.
