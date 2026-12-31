# 04: Let a Later Script's Body Write Win

Status: ready-for-human
Source: close review 2026-12-30: a later Script's Body write loses to an item that an earlier Script used
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The fault reproduced in every mode on 2026-12-30, Q11 settles the rule, and the list of calls and the table test are in place. The save shape does not change.
Spec: `docs-internal/specs/script-landing-order/spec.md` (Call order; Q9, Q11; Seam 1)

## What to build

Two Scripts run in one Timing. The first uses an item that sets the Body to Serpent. The second runs `persona.body = "Humanoid";`. The persona now ends as Humanoid, in every mode. Today the persona ends as Serpent, because the Body writes of all Scripts merge before any item lands.

- Each Script's Body write takes its place in the list ahead of that Script's own calls. It wins over the items of earlier Scripts. It loses to the items of its own Script (Q9).
- A Body write splits no group of calls. Uses, first gains and Effects land as they do today.
- Slot checks and misfits still settle once, against the Body that wins.
- The settle writes one Body line, for the Body that wins.
- Stat and trait writes keep today's order.
- A saved turn already keeps each Script's writes apart, so the save needs no new field. If you find that it does, stop and ask the spec session.

Reproduce the fault first.

## Acceptance criteria

Rows go in the table of tickets 01 to 03 and run in every mode, the quiet replay included.

- [x] An item that sets a Body, then a later Script's Body write. The Script's Body wins, and the log has one Body line. Verified: `scriptLanding.order.test.ts`: 'an item that sets a Body, then a later Script's Body write'.
- [x] A Body write, then a later Script's item that sets a Body. The item wins. Verified: `scriptLanding.order.test.ts`: 'a Body write, then a later Script's item that sets a Body'.
- [x] One Script with both, in both orders. The item wins (Q9). Verified: `scriptLanding.order.test.ts`: 'a Body write above the Script's own item…' and the older 'an item whose use sets a Body, under…'.
- [x] A Script's Body write between two uses of an earlier and a later Script. The later use wins. Verified: `scriptLanding.order.test.ts`: 'a Body write between two uses of an earlier and a later Script'.
- [x] A Body write in a Script whose calls sit between two groups moves no first gain and no Effect to another group. Verified: `scriptLanding.order.test.ts`: 'a Body write between a give and the next Script's use', 'between two Effect calls'.
- [x] The same order holds when Item Instances moved while the run waited. Verified: `scriptLanding.order.test.ts`: 'a Body write when Item Instances moved while the run waited'.
- [x] A mounted re-roll test: an On Call Tool uses the item, and a During AI Output Script sets the Body. The turn is saved, loaded and re-rolled, and the Script's Body stays. Verified: `GameViewer.rerollSavedWrites.test.tsx`. A regression guard only: it also passes without this change.
- [x] The Scripts reference states the order of Body writes between scripts. The same paragraph also says that a payment's items move after the script's own calls. Verified: read in `docs/Scripts-Reference.md`.
- [x] A changelog fragment has one Fixed line. It names only what differs from v3.12.0: in a Skill's scripts, a later script's Body write now wins over an earlier script's item. After the AI already works that way in v3.12.0. Verified: `docs-internal/changelog.d/script-landing-order-04.md`.
- [x] World and save `.json` shape unchanged. Verified: no saved field added; `calls` is runtime only.

## Landed

**Added at the spec session's ruling:** when a Script's Body write restores the old Body, the usual Body line names what came off between Scripts. Row 'an item off under a Body that a later Script overwrites'.

**Not verified**

- No run in the app. The table and the mounted test are the evidence.
- The order test has no settled timing: the machine was at 90% CPU or more.

**For you**

- Saved and world `.json` shapes did not change.
- `GLOSSARY.md` (Script Landing) now states where the Body write applies.

**Mutation check**

- M1 tested-elsewhere: src/lib/testBench/scriptCheck.test.ts
- M4 test: keeps an earlier Body through an Instant Effect that sets none
- M5 known-debt: an item run that moves no Item Instance loses only its own diagnostic lines without this condition; the condition predates this ticket
- M6 known-debt: no test has an Effect-only chain whose later Script moves a gate; the condition predates this ticket
- M7 test: names the item under its owner when the Body ends unchanged
