# 03: Give Library Entities One Migration Entry

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: a migration on every stored Library read. A dropped or reordered step shows only on a record whose old shape no test holds.

## What to build

A stored Library character passes through one entity entry in the migration module (Q1, Q4). The stored read calls it and holds no chain of its own.

- The entry takes an untyped record and returns it in the current shape.
- It runs the lone counterparts from ticket 02's step array, in the world's order. The stat-list guard runs before any step that reads a link.
- It adds the start-location drop (Q6).
- It converts carried and shared placeholders. Blueprints pass through (Q18).
- It returns the same object when nothing changes.
- It never writes.

This ticket also owns the one placeholder conversion that other callers use. The Library grid rows and a stored world's card blurb call it (Q11). Tickets 04 and 06 use it and do not build their own.

## Acceptance criteria

- [ ] The stored entity read calls the entry and imports no single migration step.
- [ ] The step order in the entry comes from the step array, not from a second list.
- [ ] A stored record with a start-location field comes back without it; the test fails when the step is removed.
- [ ] A current-shape record passed to the entry comes back as the same object.
- [ ] A record whose stat or stat-link list holds a null or a string does not throw.
- [ ] A parity fixture migrates one old-shape entity inside a small world and alone, and compares. Each world-only step is a named transform on the world result; placeholder value ids are normalized; no whole field is skipped.
- [ ] The grid rows and the world card blurb use the module's placeholder conversion.
- [ ] The entry's doc comment names each step that runs without world context, and says a read mints new placeholder value ids until the result is stored.
- [ ] Ticket 02's characterization tests and the existing stored-read tests pass unedited. A test that pins a Blueprint conversion on the stored read does not exist today; if one is found, it is named in chat first.
- [ ] World and save `.json` shape unchanged. No stored record is rewritten on read.
- [ ] No changelog fragment.
