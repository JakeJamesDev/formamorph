# 12: Hide Every Avatar Feature

Status: ready-for-agent
Blocked by: 01 — Build the App From One Steam Switch
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Each surface reads one capability.
Spec: `docs-internal/specs/steam-build/spec.md` ("Avatars" and story 11)

## What to build

A Steam player never meets a 3D Avatar control.

- No library section, no picks on characters or personas, no viewer, no customization screen and no Avatar sharing.
- Settings, shortcuts, empty states and the backup categories don't offer Avatars either.
- No blank space stays where a control was.
- The Avatar code that the Steam build can't reach should not load at start.

Ticket 11 handles files. Ticket 02 handles help texts.

## Acceptance criteria

- [ ] A test or a dev-router check covers each Avatar surface, and none appears in a Steam build.
- [ ] Opening an Avatar screen by its route leads to a normal screen, not to an error.
- [ ] Frames of the library, a character, a persona and settings are in `.scratch/frames/steam-library.png`, `steam-character.png`, `steam-persona.png` and `steam-settings.png`, dark theme, 1280 wide.
- [ ] Other builds show the same controls as today.
