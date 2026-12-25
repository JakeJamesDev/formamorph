# 08: Blueprints Check Sees Every Use

Status: ready-for-human
Blocked by: 06
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Earlier Blueprints rulings and D9 fix the sides, and each hole was reproduced.

**What to build:** The editor refuses each move into or out of Blueprints that would break a Chip or a Pin, and the notice names the use (Q3, D9; stories 18 and 19). The Copies step and Blueprint travel cover the same fields and Pins.

- [x] A move into Blueprints is refused for each world-side Chip Field in the shared world, and for each kind of world-side Pin. This includes own stat band Pins and World Option Pins. Checked: `src/lib/placeholderBlueprints.test.ts`, "holds $field on its side": every field and Pin of the shared Chip Field world.
- [x] A move out is refused while a Blueprint-side field or Pin names the Blueprint. This includes a Copy's reworded value and a Blueprint stat's band Pin. Checked: The same loop, plus the Blueprint stat band Pin and stranded Link Pin cases in `src/lib/placeholderBlueprints.test.ts`.
- [x] World trait text, Blueprint values and Copy values stay Blueprint-side. A move that is valid today for them stays valid. Checked: The same loop: each Blueprint-side field allows the move in.
- [x] A Pin's side comes from the existing Pin rule. This check has no list of its own. Checked: `blueprintMove.ts` reads `allPinRows` and `isBlueprintSideSource`.
- [x] The notice names an item, a connection, a stat group or a World Option, in every UI language. Checked: `src/lib/placeholderBlueprints.test.ts`, "names what uses %s as its own kind". Typecheck and the catalog tests hold the four languages.
- [x] The Copies step finds a Blueprint Chip in each field that can hold one, and gives the owner its Copy. Checked: `src/lib/blueprintCopies.test.ts`: the loop over own Chip Fields, the nested owned Placeholder and the own-value Pin.
- [x] Blueprint travel on import rewrites every Chip Field and Pin of the entity. What it drops does not widen beyond D6. Checked: `src/lib/blueprintTravel.test.ts`: own stats, stat groups and Link Overrides rebind; an unbound Chip and Pin drop.
- [x] Each helper that this ticket leaves with no caller is gone. Checked: `overviewTexts.ts` is deleted and `placeholderBlueprints.ts` keeps only helpers with callers.
- [x] Docs: the Blueprints page, where it says when a move is refused. One changelog fragment. Checked: `docs/World-Editor-Placeholders.md` and `docs-internal/changelog.d/chip-fields-08.md`.

For you: use a world Placeholder in an item's name, then drag it into **Blueprints**. The notice names the item.

## Landed

**Not verified**

- The notice in the running app. Tests cover it, but nobody looked at it in the browser.

**For you**

- Use a world Placeholder in an item's name, then drag it into **Blueprints**. The notice names the item.
- The Copies step now also follows Placeholders that a needed Blueprint owns. An entity can get Copies that it did not get before.
