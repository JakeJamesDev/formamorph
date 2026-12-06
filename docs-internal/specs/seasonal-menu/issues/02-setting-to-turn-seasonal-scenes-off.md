# 02: Setting To Turn Seasonal Scenes Off

Status: ready-for-human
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

- [x] The setting is on for a new profile: read from the settings defaults in a test. `useLocalSettingsSource.test.tsx` checks a fresh provider's `seasonalScenes` against the default, which is `true`.
- [x] The main menu render test from ticket 01 gains a case: December date, setting off, no overlay in the document. "is absent on a December day when the setting is off".
- [x] Turning the setting off while the menu shows removes the overlay with no reload: a DOM read in the preview. On `#dev?view=mainMenu&date=2026-12-18`, 2 layers before the click, 0 after; `aria-checked` and the stored key read `false`.
- [x] The toggle sits in the Display section and follows the settings off-state pattern: a DOM read of the section. `#seasonalScenes` sits under the Appearance heading. A plain checkbox has no dependent rows, so the off-state pattern adds nothing.
- [ ] The label and hint pass the copy sweep. Checked by hand against the Writing Guide; the `copy-sweep` skill did not run.
- [x] The changelog fragment covers the setting, folded into the unreleased Seasonal Menu entry. Fragment `seasonal-menu-02.md`, Topic "Christmas Main Menu".

## Landed

**Not verified**
- The label and hint against the `copy-sweep` skill: only a hand check against the Writing Guide ran.
- The new render test case in jsdom ran in prepare's gates only, not in the review gates.

**For you**
- Read "Seasonal Scenes" and "Shows holiday scenes on the main menu" in Settings, Display, Appearance. The hint says "holiday" because Christmas is the only season; check it still reads right when a second season ships.
- No `VITE_DEFAULT_*` twin exists, so `.env.local` needs no change.
