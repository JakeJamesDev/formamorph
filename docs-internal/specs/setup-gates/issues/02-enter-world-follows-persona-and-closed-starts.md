# 02: Enter World Follows the Persona and Closed Starts

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Q9 and Q10 fix the behavior, both faults were reproduced, and the screen has mounted tests to copy.

**What to build:** picking a persona preselects that persona's own start when it is open to them. A picked start that a later change closes shows as Random, and comes back when it opens again. Enter World's placeholder text reads the same setup as its gates (Q9, Q10).

- [x] A persona pick reads the open starts under the new persona and that persona's default picks (Q9). Ticket 01 did this in the first draft for Start and Quick Start. This ticket adds the click and a Preset's persona row, with the same code. Verified: `setupGates.rows.test.ts` (Preset), `EnterWorldFlow.test.tsx` "preselects a start that is open only to that persona" (click).
- [x] A start that is open only to the new persona is preselected. A start that is closed only to the new persona is not. Verified: the two persona-start cases in `setupGates.rows.test.ts`.
- [x] When a trait, Option, persona or cast change closes the picked start, the list shows Random as selected and the game starts at random (Q10). The game never gets a start that the list hides. Verified: `EnterWorldFlow.test.tsx` "shows Random, then the pick again"; `entryStartId` feeds the list, the pins and every start.
- [x] When the start opens again, the pick returns. A new pick by the player replaces it. Verified: "shows Random, then the pick again", "drops the closed pick when the player picks Random".
- [x] A persona pick follows D8: a hand pick that a gate closes shows Random and is kept, and one that the new persona does not list gives way to that persona's own open start. Each has a case. Verified: `personaPick.test.ts` D8 case (closed, unlisted and closed own start).
- [x] With two starts, closing the picked one keeps the Starting Location category listed with Random selected. A click on Random or on the open start does not remove the category. A mounted case covers it. Verified: `EnterWorldFlow.test.tsx` "a picked start that closes with two starts" (3 cases).
- [x] A Preset reads the start as the screen shows it: a closed pick counts as Random when it matches a location row. Verified: `entryDraft.preset.test.ts` notice case. The match gives the same answer with the stored pick, so it compares that (spec session ruling).
- [x] The placeholder pins ask Setup Gates. A pin that depends on a gate with a starting item has a mounted case. Verified: mounted case "reads the Dragon's band from a stat that needs the starting item".
- [x] The table's two persona-start rows run through the first draft, Quick Start and a Preset. The screen has a mounted case for a picked start that closes and then opens again. Verified: the two cases run first draft, Quick Start and Preset; "shows Random, then the pick again".
- [x] Docs: the Starting a Game page says what happens to a picked start that closes. One changelog fragment. Verified: `docs/Starting-a-Game.md`, `docs-internal/changelog.d/setup-gates-02.md`.

For you: pick a start, switch on a trait or Option that closes it, and check that Random reads clearly as the new choice.

## Landed

Also fixed: Setup Gates now builds starting items for a world whose only gate is on a stat.

**Not verified**

- Nothing in the criteria. No check in a running app: the mounted tests cover the screen.

**For you**

- Pick a start, switch on a trait or Option that closes it, and check that Random reads clearly as the new choice.
- In a world with two starts, close the picked one and check that the Starting Location list with one start and Random reads well.
