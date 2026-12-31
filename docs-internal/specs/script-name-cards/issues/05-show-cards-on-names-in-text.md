# 05: Show Cards on Names in Text

Status: ready-for-agent
Blocked by: 04, script-names/07
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The module names the text, `script-names` 07 finds the entries, and the spec's table says which card each case gets.
Spec: `docs-internal/specs/script-name-cards/spec.md` (Which card a name gets; Find All Uses; Q2, Q7; stories 22 to 24, 27 and 34)

## What to build

Pointing at `"Cellar"` in `location.name === "Cellar"` shows the card that `locations.Cellar` has. Text in a call, an assignment, a comparison and a `switch` case all work, for the old kinds and the new ones. Bodies and Slots wait for 06.

- The kind and the place come from the `script-names` module. The entries come from the lookup of `script-names` 07, which landed in 279bd6bcf: `nameEntries(world, owners?)(kinds, name)` in `@/lib/scriptNameEntries`. It has every kind, and it counts a Blueprint, its links and its Copies once. It is not on `CodeWorldLookup`. Build no second one.
- Compared text fits every entry with that name, and so does a name before `in`, as in `"Lantern" in items`. When it fits two or more, the card shows only the signature and the **Same Name** row.
- Text in a call reads one entry where play picks one. `location.move("Cellar")` takes the first, and `items.Torch.give("Cellar")` takes the later.
- Text that can name an entity or a location looks in both lists. `entry.moveTo("Harbor")` shows the location, and its row reads "1 entity, 1 location".
- Compared text that fits the entries of several owners, such as `trait.name === "Brave"`, gets the card with its **Owners** row.
- An id gets a card only in the places where the module says that play accepts one.
- Text of an unknown kind gets no card.
- Find All Uses lists text for the new kinds. Text that fits several entries counts for each of them.

The Design System page says that text gets a card.

## Acceptance criteria

- [ ] One card case for each form of text in the shared table, except those of Bodies and Slots.
- [ ] One case for each row of the spec's "Which card a name gets" table, for text of an old kind and of a new kind.
- [ ] For each call that picks one of two entries, a test compares the card with the sandbox. `location.move`, `moveTo` and `give` are included.
- [ ] `args.x === "Cellar"` in a World Tool and "Cellar" in a sentence have no card.
- [ ] With two items named Torch, Find All Uses lists `entry.item === "Torch"` for both, and `items.Torch` for one.
- [ ] In the shared table, no Find All Uses cell of Effects, items, Skills, Currencies and World Options is "not yet" or says that the kind has none.
- [ ] A card on text opens from the keyboard and from a tap, as on a map key.
- [ ] A frame of a card on compared text: `.scratch/frames/text-card-dark.png`, desktop width.
