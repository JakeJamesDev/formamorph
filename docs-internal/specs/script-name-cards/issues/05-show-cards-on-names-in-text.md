# 05: Show Cards on Names in Text

Status: ready-for-human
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

- [x] One card case for each form of text in the shared table, except those of Bodies and Slots. (`codeCards.text.test.ts`, "each form of text in the shared table")
- [x] One case for each row of the spec's "Which card a name gets" table, for text of an old kind and of a new kind. (same file, "which card a name gets", "compared text over several owners", "the path of the entry a comparison reads")
- [x] For each call that picks one of two entries, a test compares the card with the sandbox. `location.move`, `moveTo` and `give` are included. (`location.move`, entity `move`, `give`, `moveTo`, Effect `apply`, `from` and `remove`, Currency `balance` and `pay`)
- [x] `args.x === "Cellar"` in a World Tool and "Cellar" in a sentence have no card. (same file)
- [x] With two items named Torch, Find All Uses lists `entry.item === "Torch"` for both, and `items.Torch` for one. (same file, "Find All Uses with two items named Torch")
- [x] In the shared table, no Find All Uses cell of Effects, items, Skills, Currencies and World Options is "not yet" or says that the kind has none. (no `noUses` mark on those rows; `scriptNames.uses.test.ts` runs each)
- [x] A card on text opens from the keyboard and from a tap, as on a map key. (`CodeArea.cards.test.tsx`, one keyboard case and one tap case)
- [x] A frame of a card on compared text: `.scratch/frames/text-card-dark.png`, desktop width. (Design System page, **Compared Text** sample)

## Landed

`src/lib/codeTextReading.ts` says which card a text name gets. `codeCard` builds it.

**What ticket 06 must add for Bodies and Slots:** add `body` and `equipSlot` to `TextCardKind` and `cardKinds` in `codeTextReading.ts`, to `textCardKind` in `codeCards.ts`, and a case in `keyName` where the card needs an owner. A Body that code assigns reads the first Body with the name. `equip` fits every Slot with the name.

**Changes beyond the ticket**

- A box with no card lookup shows a plain signature for text of one kind. It gives no card for a dictionary entry.
- Three tests from earlier tickets now expect a card where they expected none.
- The unused `card` flag on a text name is gone.

**Known gaps**

- Find All Uses lists text in a call for every entry with the name, not only the entry that the call reads. With two places named Cellar, `location.move("Cellar")` shows for both. This is older than this ticket. The spec's table says "for the entry it reads".
- An entity's own stat, trait or placeholder gets no card when a later entity has the owner's name, or when the owner has no name.
- Two nested placeholders of one name under two parents show a **Same Name** clash. The spec gives no rule for this case.

**Not verified**

- No hover, tap or keyboard check in the running app. jsdom tests cover them.

**For you**

- Do we want Find All Uses to follow the call's pick? It changes what a rename rewrites, so it needs its own ticket.

**Mutation check**

The last run was before the review fixes. It caught 72 faults, missed 13 and did not reach 2. Most of those left are in `codeTextReading.ts`: the order of owners and the fallback for a box with no card lookup. The review fixes added tests for a linked Blueprint stat, nested placeholders and the calls that pick an entity. The full list is in the lane's `script-name-cards-05.mutation.log`.
