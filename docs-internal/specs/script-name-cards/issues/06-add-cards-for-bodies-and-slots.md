# 06: Add Cards for Bodies and Slots

Status: ready-for-human
Blocked by: 05 — Show Cards on Names in Text
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. 05 gives text its card, and 02 shows the landing on a row that this ticket copies.
Spec: `docs-internal/specs/script-name-cards/spec.md` (The rows; Which card a name gets; Open; Q1, Q4, Q14, Q15; stories 20, 21, 30, 31 and 33)

## What to build

Pointing at `"Wolf"` in `persona.body = "Wolf"` shows the Slots of that Body. Pointing at `"Left Hand"` in `entry.equip("Left Hand")` shows the Bodies that have the Slot and the items that fit it.

- The rows come from the spec's table. A capacity of 1 shows no number.
- An assigned Body name reads the first Body with that name. Compared text fits every one.
- A Slot name in `equip` fits every Slot with that name, because the item decides which one counts.
- An equipment Slot and a template slot are two kinds in the code. The card reads "(Slot)" and "(slot)".
- Open goes to the Items tab, selects Equipment Settings, scrolls to the row and shows the Landing Pulse. A Body row expands. A Slot row has nothing to expand.
- A second Open on the same row lands again.
- Find All Uses lists both kinds in every script home.
- Find All Uses follows the pick of a call and of an assignment, for every kind. Today `location.move("Cellar")` counts for both of two Cellars, because the `text` case of `nameUseOffsets` (`src/lib/codeNameUses.ts`) takes every entry with the name. The card already knows the one that play reads. When only play can decide, the line counts for each. `equip` and compared text still count for each. Renames do not use this code, so they still list the line for both.

The Design System page names both kinds.

## Acceptance criteria

- [x] A Body shows its Slots with their capacity. The world's first Body has **Default**. Evidence: `codeCards.text.test.ts`, "shows a Body’s Slots with their capacity, and Default on the first Body".
- [x] A Slot shows the Bodies that have it, with the capacity in each, and the items that fit it. A list of more than 12 items ends with "and N more". Evidence: `codeCards.text.test.ts`, the Bodies, Items That Fit and "and N more" cases.
- [x] With two Bodies named Wolf, `persona.body = "Wolf"` shows the first one with the **Same Name** row, and `body.name === "Wolf"` shows only the clash. A test compares the first case with the sandbox. Evidence: `codeCards.text.test.ts`, "shows the first of two Bodies for an assignment, which is the one the sandbox picks" and the compared case.
- [x] With two Slots named "Left Hand", `equip` shows only the clash. Evidence: `codeCards.text.test.ts`, the two-Slot clash case.
- [x] A test mounts the World Editor and opens a Body and a Slot from their cards. The list is long enough to start collapsed. The Body row is expanded and has focus, and the Slot row has focus. Evidence: `WorldEditor.cardOpen.test.tsx`, the Body and Slot open cases.
- [x] Find All Uses on a Slot lists each script line that equips into it. Evidence: `codeCards.text.test.ts` and `scriptNames.uses.test.ts`.
- [x] With two locations named Cellar, Find All Uses lists `location.move("Cellar")` for the first only, and `items.Torch.give("Cellar")` for the later only. `location.name === "Cellar"` lists for both. With two Bodies named Wolf, `persona.body = "Wolf"` lists for the first only. A rename of either Cellar still lists the call. Evidence: `codeCards.text.test.ts`, "Find All Uses follows the pick of a call and of an assignment". The rename: `statCodeRename.certain.test.ts`, unchanged code.
- [x] In the shared table, no Find All Uses cell of the seven kinds is "not yet" or says that the kind has none. Evidence: `scriptNames.uses.test.ts` over `scriptNameTable.ts`.
- [x] Every new label is in all four language catalogs. Evidence: `src/i18n/catalog.test.ts` passed.
- [x] Frames of both cards: `.scratch/frames/body-card-dark.png`, `.scratch/frames/body-card-light.png` and `.scratch/frames/slot-card-dark.png`, desktop width. Evidence: Taken at 1280 px, plus `slot-card-light.png`.

## Landed

- A Slot id in `equip` also gets the card and a Find All Uses line. The spec review found this gap. A Slot name wins over an id, as in play.
- `codeCards.location.test.ts` now expects the call under the first of two locations only. This ticket changes that behavior.
- `scriptNameTable.ts`: the Body fixture gained `entries: []`, and the two rows lost their "no uses" mark.
- The currency, code-use and equipment reveals now share `revealStore.ts`.
- The Design System page names both kinds. Its template slot row now reads "Template slot".
- Frames: [Body dark](../../../../.scratch/script-name-cards-06/frames/body-card-dark.png), [Body light](../../../../.scratch/script-name-cards-06/frames/body-card-light.png), [Slot dark](../../../../.scratch/script-name-cards-06/frames/slot-card-dark.png).

**Not verified**

- The frames come from the Design System page, not from a hover in the World Editor.
- Open and the Landing Pulse have component tests only, with no look in a real browser.

**For you**

- Nothing.

**Mutation check**

- M1 same-behavior: no name reaches the split signature of a Body or a Slot; the test "labels the Body and Slot cards with their own kinds" covers the two labels
- M2 tested-elsewhere: src/managers/itemsTab.codeUseReveal.test.tsx
- M3 test: lists a shared name’s line under each Body or Slot that has it, and no other
- M4 test: lists a shared name’s line under each Body or Slot that has it, and no other. By hand with `return true` on that line, this test and the compared-line test fail
- M5 same-behavior: a name that no Body has gets no card, so the lookup always finds one
- M6 known-debt: no test disposes the editor actions while a reveal waits, and the currency reveal has the same gap
- M7 same-behavior: React ignores an update to an unmounted listener
- M8 test: takes a waiting reveal once, so the next mount lands nothing
- M9 test: asks the built lookup for a Body and a Slot
- M10 test: asks the built lookup for a Body and a Slot
- M11 known-debt: no test sends a late `settle` after a newer request; the code moved unchanged from the two older reveals
