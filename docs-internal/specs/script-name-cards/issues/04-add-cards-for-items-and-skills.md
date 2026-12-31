# 04: Add Cards for Items and Skills

Status: ready-for-human
Blocked by: 03 — Add Cards for Effects
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec lists each row, and 03 builds the source facts and the `self` record that this ticket uses.
Spec: `docs-internal/specs/script-name-cards/spec.md` (The rows; `self`; Q6, Q8, Q10, Q11; stories 6 to 13, 32, 36 and 37)

## What to build

Pointing at `items["Venom Vial"]` shows its value, the Slots it fits, its uses and who starts with it. Pointing at `skills.Bite` shows its target, cost, cooldown and results.

- The rows of both kinds come from the spec's table. A Skill's **Target** always shows.
- A Skill's description is the player's, else the AI's.
- A scaled result reads as its base amount and the word "scaled", such as "Health −20, scaled".
- **Comes From** on a Skill lists the entities that have it, and the items, Effects and traits that give it.
- **Comes From** on an item lists the player, the entities and the locations that have it in a new game. Where a World Option places the item, the row names the Option and its value.
- `self` in an item's or a Skill's script shows that record, as 03 does for an Effect.
- `self.placeholders.Edge` in an item's script shows the card of that item's placeholder. The resolver names it with the route `self`. Find All Uses for that name belongs to `script-names` 07.
- Open, Find All Uses, the suggestion list and the **Same Name** row work as in 02.

Item States and money text get no card. Text such as `entry.item === "Lantern"` waits for 05.

## Acceptance criteria

- [x] An item with every row set shows each row of the spec's table, in order. An item at its defaults shows no row. Test: `codeCards.items.test.ts`, "shows every row in order" and the defaults case.
- [x] Slots read as "Either of" or "All of". Uses come with When Empty. Each Change says when it acts. Tests: slot, When Empty and timing cases in `codeCards.items.test.ts`.
- [x] An item's **Comes From** lists the player, an entity, a location and a World Option with its value. A test asserts that the help names the same ones. Test: "agrees with the help about who has it".
- [x] A Skill with every row set shows each row in order. A Skill at its defaults shows **Target** only. Tests: the full Skill and default Skill cases.
- [x] A Skill's **Comes From** lists an entity, an item, an Effect and a trait. A test asserts that the help names the same ones. Test: "agrees with the help about who gives it".
- [x] `self` in an item's script and in a Skill's script shows that record. Find All Uses on the record lists its `self` lines. Tests: the `self` cases, and `useScriptBoxContext.parity.test.tsx`.
- [x] `self.placeholders.Edge` in an item's script shows the card of that item's placeholder, with Open. Test: "shows the card of the item’s own placeholder". `codeCard` returns the Open target.
- [x] With two items named Torch, Find All Uses lists `items.Torch` for the one that the script reads, and not for the other. Test: "lists a map line for the one a script reads".
- [x] Open selects the item and the Skill on their tabs. Test: the item and Skill cases in `WorldEditor.cardOpen.test.tsx`.
- [x] The shared table's map-key cells for both kinds are filled for Find All Uses. Test: `scriptNames.uses.test.ts` over `scriptNameTable.ts`.
- [x] Every new label is in all four language catalogs. en, de, es and ru have each new key. Typecheck passes.
- [x] Frames of both full cards: `.scratch/frames/item-card-dark.png`, `.scratch/frames/item-card-light.png` and `.scratch/frames/skill-card-dark.png` at desktop width, and `.scratch/frames/item-card-mobile.png` at mobile width. Frames are in `.scratch/script-name-cards/frames/`.

## Landed

**Not verified**

- No live World Editor run. The frames come from the Design System showcase.
- No screen reader run.
- The mobile frame lifts the card out of the showcase panel, which is narrower than the card.
- The frames show no character's trait and no unnamed record.

**For you**

- How it looks: `#dev?modal=designSystem&tab=code-card`, samples **Item** and **Skill**. Frames: `.scratch/script-name-cards/frames/`.
- The in-app help writes an on/off World Option as "On". The card writes "true", as ruled.
- A Skill whose cost stat is deleted shows no **Cost** row. The Skill still refuses to run in play, and the help names a deleted stat.
- An unnamed holder or giver reads as its kind alone, such as "Entity". An unnamed Slot is left out of **Slots**.
- A name that an item's `self.placeholders` lacks now gets no card.
- I removed the old test that said items and Skills get no card.

**Mutation check**

- M1 test: words each timing, and stops Changes at the cap
- M2 test: the item and Skill cases in `WorldEditor.cardOpen.test.tsx`, which the check does not run
- M3 test: shows no Same Name for placeholders of different names, and no card for a name the item lacks
- M4 test: has no card for a name the world lacks
- M5 same-behavior: the scale direction is 1 or −1, so dividing gives the same number.
- M6 test: reads only the item’s own placeholders under self.placeholders
- M7 test: reads only the item’s own placeholders under self.placeholders
- M8 test: reads a nested placeholder of the item
- M9 test: names a character in the clauses of the character’s own trait
- M10 test: counts the nested placeholders of one name
- M11 test: agrees with the help about who has it
- M12 same-behavior: the line is gone. The shared source facts now name the value.
- M13 test: words each timing, and stops Changes at the cap
