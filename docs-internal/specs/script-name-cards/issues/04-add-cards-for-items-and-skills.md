# 04: Add Cards for Items and Skills

Status: ready-for-agent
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

- [ ] An item with every row set shows each row of the spec's table, in order. An item at its defaults shows no row.
- [ ] Slots read as "Either of" or "All of". Uses come with When Empty. Each Change says when it acts.
- [ ] An item's **Comes From** lists the player, an entity, a location and a World Option with its value. A test asserts that the help names the same ones.
- [ ] A Skill with every row set shows each row in order. A Skill at its defaults shows **Target** only.
- [ ] A Skill's **Comes From** lists an entity, an item, an Effect and a trait. A test asserts that the help names the same ones.
- [ ] `self` in an item's script and in a Skill's script shows that record. Find All Uses on the record lists its `self` lines.
- [ ] `self.placeholders.Edge` in an item's script shows the card of that item's placeholder, with Open.
- [ ] With two items named Torch, Find All Uses lists `items.Torch` for the one that the script reads, and not for the other.
- [ ] Open selects the item and the Skill on their tabs.
- [ ] The shared table's map-key cells for both kinds are filled for Find All Uses.
- [ ] Every new label is in all four language catalogs.
- [ ] Frames of both full cards: `.scratch/frames/item-card-dark.png`, `.scratch/frames/item-card-light.png` and `.scratch/frames/skill-card-dark.png` at desktop width, and `.scratch/frames/item-card-mobile.png` at mobile width.
