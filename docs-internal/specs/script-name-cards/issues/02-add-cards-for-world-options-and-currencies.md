# 02: Add Cards for World Options and Currencies

Status: ready-for-agent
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

- [ ] A World Option of each type shows its rows from the spec's table, once with every row set and once with each row at its default.
- [ ] An on/off Option lists `true` and `false`. A list of more than 12 values ends with "and N more".
- [ ] The badge is **Writable** in a world script and **Read-Only** in the script of a user Tool.
- [ ] A Currency of each type shows its rows. A Currency that items back names each item with its worth.
- [ ] A test mounts the World Editor, opens the card's link for a Currency in a list that starts collapsed, and asserts that the row is expanded and has focus.
- [ ] Open on a World Option selects it on its tab.
- [ ] Find All Uses on each kind lists its map keys in a world, World Tool, item, Effect, Skill, stat and trait script, and in a script that an entity owns. The shared table's map-key cells for both kinds are filled.
- [ ] The editor of a user Tool, the library editor and the template dialog show no Open or Find All Uses on the new cards.
- [ ] Every new label is in all four language catalogs.
- [ ] Frames of both cards: `.scratch/frames/option-card-dark.png`, `.scratch/frames/option-card-light.png` and `.scratch/frames/currency-card-dark.png` at desktop width, and `.scratch/frames/option-card-mobile.png` at mobile width.
