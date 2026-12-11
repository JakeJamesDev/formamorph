# 02: Selected Chip Scopes

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium, the default: new scopes beside the existing Entities scopes (here, sublocations, reachable, known, inscene) in chip values, which are the example. The chip-values tests check the result.

## What to build

The selection reaches prompt text through the existing chips (Q10, Q11, Q22).

- The Chip Scene takes an optional selection, as a per-turn value like activated lore.
- The Entities, Location and Dictionary chips gain a `selected` scope:
  - Entities: Full blocks, Summary blocks and the Name Only list, each block with its here mark ("not here" for an absent record).
  - Location: the current location in full, and each selected other location as a summary marked not here.
  - Dictionary: the selected lore entries.
- With no selection, each `selected` scope renders the scope it replaces: here, sublocations, reachable, known, and keyword lore. The worst turn equals today's.
- The chip editor offers the new scope like the others, with Chip Options rows that apply.

## Acceptance criteria

- [ ] Chip-values tests: a scene with a selection renders each tier and the here mark; a scene without one renders today's scopes byte-equal.
- [ ] Each guard is proved to bite.
- [ ] Every default prompt renders unchanged: no default preset uses the new scope yet.
- [ ] The scope appears in the chip editor's palette and its Chip Options, checked in the dev-router frame `.scratch/frames/selected-scope.png`, dark theme, 1280 wide.
