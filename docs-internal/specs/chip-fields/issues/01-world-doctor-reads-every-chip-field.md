# 01: World Doctor Reads Every Chip Field

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec's field table fixes the list, each fault was reproduced, and the shared world checks the result.

**What to build:** World Doctor's Fix keeps a Placeholder that any Chip Field uses, Overrides included. A Chip that points at a missing Placeholder is reported in every Chip Field. Both read the new Chip Field module (Q1, Q2, D1, D2, D3, D8, D11; spec, The Chip Field module).

This ticket owns two things that later tickets use:

- **The module:** the field table, the texts of one record, the walk of a whole world with owners, and the answer to "does this field take Chips?".
- **The shared world:** a Chip in every Chip Field, each with its own Placeholder, and separately one Pin of every kind. It also holds each state that the editor guard needs, as the spec lists them.

- [x] Each field is declared once, in a form that ticket 06 can use for rewriting without a second list. *(`CHIP_FIELDS` in `src/lib/chipFields.ts`, the world walk in `src/lib/chipWorld.ts`; dot paths with snapshot paths for Overrides; no reader in it names a field again)*
- [x] Fix keeps every Placeholder in the shared world, field by field, and still deletes a world Placeholder that nothing uses. *(`chipFields.test.ts`, one row per field; "Fix still deletes a placeholder nothing uses")*
- [x] A Chip in a Copy's reworded value and in a stat Link's Override counts as a use. The Blueprint snapshot beside it does not (D1). *(rows `copy.reworded`, `stat link.*`; the snapshot rows)*
- [x] The places in D2 still protect a Placeholder. A Chip in a Pin's own text now does too. *(`rules.test.ts` rows, one added for an old stat update prompt; the Pin text rows in `chipFields.test.ts`)*
- [x] A dead Chip is reported once: by the unknown-Chip rule in a text field, and by the missing-Placeholder rule in a value or a reworded value. *("reports a dead chip in … once" rows)*
- [x] The rules for a Blueprint Chip in the wrong field, a dead path and a missing slot cover the added fields. Values of Blueprints and Copies raise no new finding for a valid Blueprint Chip. *("refuses a blueprint chip…" and "checks a dead path and a missing slot…")*
- [x] A drop in the World Editor's Placeholders tree follows D11. A test covers a named row, an unnamed row, and a row that only its new parent's values name. *("a drop in the Placeholders tree" rows)*
- [x] No Catalog text is read during the walk, so it runs outside the editor. *("reads no Catalog text while it walks")*
- [x] Each helper that this ticket leaves with no caller is gone. Helpers that later tickets still read stay. *(`worldPromptTexts` removed; typecheck green; `entityTexts`, `overviewTexts`, `itemTexts`, `bookTexts` still have readers)*
- [x] The Landed section lists each World Doctor finding that changed in the bundled worlds, with its reason. *(see below)*
- [x] One changelog fragment. *(`docs-internal/changelog.d/chip-fields-01.md`)*

For you: put a Chip in a location's Locked Text and nowhere else. World Doctor lists no unused Placeholder.

## Landed

Bundled worlds: no World Doctor finding changed. All rules ran on the eight worlds before and after, with the same output.

The Test Bench opening Rolls now cover the added fields, because they read the same texts. Ticket 04 still owns play, the Pin rows and their tests.

The module is two files. `chipFields.ts` holds the field table and the texts of one record. `chipWorld.ts` holds the whole-world walk. Keep tree and trait imports out of `chipFields.ts`: many modules import it, and those imports made a cycle that broke the Layer transition default.

The site's feedback route ceiling rose from 113 to 114 modules, for `chipFields`.

A Pin on a stat Link whose original stat is gone is still not read, as before this ticket.

**Not verified**

- Not checked in the running editor. The rules and the drop were tested through their functions.

**For you**

- Put a Chip in a location's Locked Text and nowhere else. World Doctor lists no unused Placeholder.
