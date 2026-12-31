# 02: Add Cards for World Options and Currencies

Status: ready-for-human
Blocked by: 01 — Show Which Entry a Script Reads When Names Are Shared
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec lists each row, the old kinds show the pattern, and Settings shows the landing.
Spec: `docs-internal/specs/script-name-cards/spec.md` (The rows; The signature; Open; Find All Uses; Hosts; Q1, Q4, Q12, Q13; stories 14 to 19, 28, 29, 31, 38 to 43)

## What to build

Pointing at `options["Reply Length"]` shows its type, its default and its Allowed Values. Pointing at `currencies.Coin` shows what backs it. Both cards have **Open** and **Find All Uses**.

This ticket builds the path that 03, 04 and 06 follow: the kind, its lookup, its rows, Open, and Find All Uses.

- A World Option card has the rows of the spec's table and the **Writable** badge. In the script of a user Tool the badge is **Read-Only**. Its signature type is `string`, `number` or `boolean`. A Preset has no card and does not count in a clash.
- A Currency card has its type, the stat or each item with its worth, and **Default** on the world's first Currency.
- Open on a World Option selects it on its tab. Open on a Currency goes to the Items tab, selects Currencies, expands the row, scrolls to it and shows the Landing Pulse. A second Open lands again.
- Find All Uses reads every script home for both kinds.
- The **Same Name** row and the clash rule of 01 cover both kinds.
- The suggestion list shows the same card beside each name.
- The card tests get a list typed by kind, so that a kind without a case fails the typecheck.

Text such as `price.currency === "Coin"` waits for 05. The Find All Uses cells for text stay "not yet" in the shared `script-names` table, with 05 as the ticket that fills them.

The showcase gains one World Option. The Design System text names the new kinds. Its line about hidden links says "the Tool editor", but the script of a World Tool shows both links. Correct it to the editor of a user Tool.

## Acceptance criteria

- [x] A World Option of each type shows its rows from the spec's table, once with every row set and once with each row at its default. Evidence: `codeCards.optionCards.test.ts`: choice, on/off and number, each with rows set and at default.
- [x] An on/off Option lists `true` and `false`. A list of more than 12 values ends with "and N more". Evidence: Same file: "lists true and false for an on/off Option" and "cuts a long value list".
- [x] The badge is **Writable** in a world script and **Read-Only** in the script of a user Tool. Evidence: Same file: "is Writable in a world script and Read-Only in a user Tool script".
- [x] A Currency of each type shows its rows. A Currency that items back names each item with its worth. Evidence: Same file, the "a Currency card" tests.
- [x] A test mounts the World Editor, opens the card's link for a Currency in a list that starts collapsed, and asserts that the row is expanded and has focus. Evidence: `WorldEditor.cardOpen.test.tsx`: "expands a Currency in a collapsed list and focuses its row".
- [x] Open on a World Option selects it on its tab. Evidence: `WorldEditor.cardOpen.test.tsx`: the "a World Option" case.
- [x] Find All Uses on each kind lists its map keys in a world, World Tool, item, Effect, Skill, stat and trait script, and in a script that an entity owns. The shared table's map-key cells for both kinds are filled. Evidence: Same card test file, "Find All Uses" over eight homes. `scriptNames.uses.test.ts` fills the cells.
- [x] The editor of a user Tool, the library editor and the template dialog show no Open or Find All Uses on the new cards. Evidence: `codeCardNavigation.hosts.test.tsx` (unchanged) and `CodeArea.open.test.tsx`: no navigation, no links.
- [x] Every new label is in all four language catalogs. Evidence: The four `codeCards` catalogs (en, de, es, ru).
- [x] Frames of both cards: `.scratch/frames/option-card-dark.png`, `.scratch/frames/option-card-light.png` and `.scratch/frames/currency-card-dark.png` at desktop width, and `.scratch/frames/option-card-mobile.png` at mobile width. Evidence: The four files are in the worktree's `.scratch/frames/`.

## Landed

**How to add a kind**

1. `codeWorldLookup.ts`: add the record type, the lookup method, its `lazyLookup` line, `cardIndex`, and the `CodeCardWorld` list.
2. `useScriptBoxContext.ts`: add the list to `reads`.
3. `codeCards.ts`: add the kind to `CodeCardKind`, `kindLabel`, `CountedKind`, `sameNameValue` and `CodeCardItem`. Write the details function and the `codeCard` case. A name the world lacks returns null.
4. `codeItemUses.ts`: add the `matcherOf` case.
5. `editorActions.ts`: add the `openCodeCardItem` case. A list that mounts late needs a reveal store such as `currencyReveal.ts`.
6. Add the labels to the four catalogs.
7. `scriptNameTable.ts`: remove `noUses`. Fill `ITEMS` in `scriptNames.uses.test.ts`.
8. `codeCards.optionCards.test.ts`: add the path to `CARD_PATHS`. The typecheck fails without it.

**Not verified**

- No screen reader run.
- No settled timing for `codeCards.optionCards.test.ts` and `CodeArea.open.test.tsx`. Each run had the CPU near 100%.
- No live World Editor run. The frames come from the Design System showcase.
- The mobile frame lifts the card out of the showcase panel, which is narrower than the card.
- The hosts test did not gain a case. It checks which navigation each host passes, which is the same for every kind.

**For you**

- How it looks: `#dev?modal=designSystem&tab=code-card`, samples **World Option** and **Currency**. The Currency sample is one more than the ticket asked for.
- `currencyReveal.ts` and `codeUseReveal.ts` have the same store shape. A third reveal is the time to share it.

**Mutation check**

- M1 test: draws every kind of card in both themes, from the production card model
- M2 test: reaches a list that is already mounted, again for the same Currency, until cleared
- M3 test: reaches a list that is already mounted, again for the same Currency, until cleared
- M4 accepted: the cleanup only drops the listener of an unmounted list.
- M5 test: reaches a list that is already mounted, again for the same Currency, until cleared
- M6 same-behavior: the server snapshot runs only in server rendering, which the app does not use.
- M7 accepted: no test closes the editor between Open and the list's mount.
- M8 test: shows a global stat that backs it, and Default on the first Currency
- M9 test: shows every row of a choice, and the player’s description
- M10 removed: the line repeated the switch's default.
