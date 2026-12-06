# 06: Give Library Dictionaries One Migration Entry

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium, not high, though it is a migration: the chain is two steps, it adds no behavior, and ticket 03 is the in-repo example it copies. The existing stored-read and file tests check the whole result.

## What to build

A Library dictionary passes through one dictionary entry in the migration module (Q1). The stored read and the dictionary file import call it and hold no chain of their own.

- The entry runs the entry-key conversion and the placeholder conversion from ticket 03.
- It returns the same object when nothing changes.
- It adds no behavior.
- The dictionary steps get their class in ticket 02's step array if they lack a lone counterpart name.

## Acceptance criteria

- [ ] The stored dictionary read and the dictionary file import call the entry and import no single migration step.
- [ ] The file import runs the entry after its kind check and format gate.
- [ ] A parity test migrates one old-shape book inside a small world and alone, and compares, with placeholder value ids normalized.
- [ ] A current-shape book comes back as the same object.
- [ ] The dictionary grid rows use the module's placeholder conversion.
- [ ] The existing stored-read and dictionary file tests pass unedited.
- [ ] World and save `.json` shape unchanged.
- [ ] No changelog fragment.
