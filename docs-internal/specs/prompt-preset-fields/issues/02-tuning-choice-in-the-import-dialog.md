# 02: Tuning Choice in the Import Dialog

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec gives the three labels and when the checkbox shows, and the dialog tests and one measurement check the result.

**What to build:** the import dialog tells the player what happens to the **Tuning**, and lets them choose whenever a choice exists (spec: Q4, Q7; Import dialog, Copy and docs).

- [x] The tuning checkbox shows when the file holds any Tuning field, read from the table, or while Overwrite is checked. A file with only a reasoning budget shows it. (Dialog test `offers a new preset the tuning of a file that holds only a reasoning budget`; it fails with the old field list.)
- [x] The checkbox starts checked. Clearing Overwrite on a file with no tuning hides it again. (Dialog test `shows the choice for a file with no tuning only while Overwrite is checked`.)
- [x] The label has three forms: a new preset, an overwrite with tuning in the file, and an overwrite with no tuning in the file. It starts from the spec's proposed text and follows the Writing Guide. It never says that only the prompt text is imported. (Dialog tests read all three labels.)
- [x] An overwrite by a file with no tuning applies the default tuning when the box is checked. It keeps the current tuning when the box is unchecked. (`SettingsContext.presetFields.test.tsx`, the four `an overwrite …` cases.)
- [x] The Overwrite checkbox stays under the pointer when the player checks it, so a second click in the same place clears it. The position is measured in the running app before and after the click, at a desktop and a mobile width, for a file with tuning and a file without. The numbers go in the ticket. (Measured below.)
- [x] The dialog tests cover when the checkbox shows, and its label in each of the three cases. (Three tests under `ImportPresetDialog: tuning choice`.)
- [x] All four locales hold the new labels. (`settings.json` in en, de, es, ru.)
- [x] The help page on prompts describes the checkbox as its labels do. (`docs/Prompts.md`, Sharing a Preset.)
- [x] Changelog fragment `docs-internal/changelog.d/prompt-preset-fields-02.md` covers the tuning choice on an overwrite. (`prompt-preset-fields-02.md`.)

Out of this ticket: what a replace keeps or drops (01).

For you: read the three labels in the import dialog. Import a file over one of your presets to see the overwrite forms.

## Landed

The tuning checkbox sits below Overwrite (spec session ruling). The dialog holds its top edge and has its own height limit.

Overwrite checkbox position (x, y in px) before the click, after it, and after a second click:

| Viewport | File without tuning | File with tuning |
|---|---|---|
| 1280x800 | 408.7, 613 (all three) | 408.7, 591 (all three) |
| 375x812 | 24.7, 619 (all three) | 24.7, 589 (all three) |
| 375x667 | 24.7, 546.5 (all three) | 24.7, 496.7 (all three) |

On 375x667 the dialog scrolls inside, and the Overwrite button stays reachable by scroll. A forced close kept the dialog's center still.

Frame: `.scratch/prompt-preset-fields-02/frames/overwrite-no-tuning.jpg`

**Not verified**

- The close animation was checked on the dev route by setting the closed state, not by closing the dialog from Settings.
- The de, es and ru labels were not read in the running app.

**For you**

- Read the three labels in the import dialog. Import a file over one of your presets to see the overwrite forms.
