# 01: Compare and Replace From a File

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: no stored or exported shape changes. The export-then-import tests and the field guard settle the result. The update review's current compare is the example to extend.

**What to build:** importing one file on the Main Menu, for an item the library already holds, judges and replaces content correctly (spec: Comparing content, D6, Q8). An unchanged export counts as the same content. A changed placeholder counts as different. A card replacement keeps the fields a card cannot carry. This ticket owns the comparison, the shared list of fields a card cannot carry, and the function that merges a card into a held entity. Later tickets only call them.

- [ ] The failing test comes first for spec problems 7 (a card replacement deletes fields) and 8 (a placeholder-only change reads as the same). If one does not reproduce, the ticket records it and drops that fix.
- [ ] A file compares with the held item in the form that item exports. Placeholders, shared placeholders and blueprints count. The comparison for world copies does not change.
- [ ] An item exported and imported unchanged is "same": an entity with a WebP portrait, with a PNG or JPEG portrait, without a portrait, and with openings; and a dictionary. Any case the comparison cannot settle answers "different".
- [ ] A listing compares in full form through the same function. Ticket 02 calls it.
- [ ] A replacement from a card keeps the held values of every field a card cannot carry, and the held id of each matching opening. A Routine Condition on such an opening still resolves.
- [ ] A test fails when an entity field is neither in the card nor in the shared list.
- [ ] The update review gives the worlds the merged content, not the file's content. A linked copy keeps its Routines after Update.
- [ ] A changelog fragment covers the lost fields and the missed placeholder changes.

Out of this ticket: the comparison of a card's Avatar (03), credits-only differences (03), and any new dialog.
