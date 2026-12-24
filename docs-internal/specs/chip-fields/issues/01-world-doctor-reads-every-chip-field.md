# 01: World Doctor Reads Every Chip Field

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec's field table fixes the list, each fault was reproduced, and the shared world checks the result.

**What to build:** World Doctor's Fix keeps a Placeholder that any Chip Field uses, Overrides included. A Chip that points at a missing Placeholder is reported in every Chip Field. Both read the new Chip Field module (Q1, Q2, D1, D2, D3, D8, D11; spec, The Chip Field module).

This ticket owns two things that later tickets use:

- **The module:** the field table, the texts of one record, the walk of a whole world with owners, and the answer to "does this field take Chips?".
- **The shared world:** a Chip in every Chip Field, each with its own Placeholder, and separately one Pin of every kind. It also holds each state that the editor guard needs, as the spec lists them.

- [ ] Each field is declared once, in a form that ticket 06 can use for rewriting without a second list.
- [ ] Fix keeps every Placeholder in the shared world, field by field, and still deletes a world Placeholder that nothing uses.
- [ ] A Chip in a Copy's reworded value and in a stat Link's Override counts as a use. The Blueprint snapshot beside it does not (D1).
- [ ] The places in D2 still protect a Placeholder. A Chip in a Pin's own text now does too.
- [ ] A dead Chip is reported once: by the unknown-Chip rule in a text field, and by the missing-Placeholder rule in a value or a reworded value.
- [ ] The rules for a Blueprint Chip in the wrong field, a dead path and a missing slot cover the added fields. Values of Blueprints and Copies raise no new finding for a valid Blueprint Chip.
- [ ] A drop in the World Editor's Placeholders tree follows D11. A test covers a named row, an unnamed row, and a row that only its new parent's values name.
- [ ] No Catalog text is read during the walk, so it runs outside the editor.
- [ ] Each helper that this ticket leaves with no caller is gone. Helpers that later tickets still read stay.
- [ ] The Landed section lists each World Doctor finding that changed in the bundled worlds, with its reason.
- [ ] One changelog fragment.

For you: put a Chip in a location's Locked Text and nowhere else. World Doctor lists no unused Placeholder.
