# 02: Setting To Turn Seasonal Scenes Off

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet at medium: it copies the existing boolean toggles in the Display settings section and the settings off-state pattern, and the render test checks the whole result.

## What to build

A player can turn seasonal scenes off (Q10). One boolean setting, on by default, in the Display section of Settings. With it off, the overlay host renders nothing in any season.

- The default lives with the other settings defaults. If the default gets an environment twin, the landing notes say so, since the user's local environment file is theirs to edit.
- The label and hint are written from the Writing Guide, from a facts list. The spec holds no player-facing strings.
- The setting is not part of any world or save file.

## Acceptance criteria

- [ ] The setting is on for a new profile: read from the settings defaults in a test.
- [ ] The main menu render test from ticket 01 gains a case: December date, setting off, no overlay in the document.
- [ ] Turning the setting off while the menu shows removes the overlay with no reload: a DOM read in the preview.
- [ ] The toggle sits in the Display section and follows the settings off-state pattern: a DOM read of the section.
- [ ] The label and hint pass the copy sweep.
- [ ] The changelog fragment covers the setting, folded into the unreleased Seasonal Menu entry.
