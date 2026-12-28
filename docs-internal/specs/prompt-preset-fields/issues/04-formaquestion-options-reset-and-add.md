# 04: Formaquestion Options Reset and Add New Preset

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. It copies the footer Reset of ticket 03 and the Add New Preset rule of ticket 01, and rendered tests check the result.

**What to build:** the Formaquestion Prompts tab gets the same Options Reset as Settings, and its **Add New Preset…** starts from Default (spec: Q9, Q11 to Q13; Actions, Reset).

- [ ] The Options footer has the Reset button and confirm dialog of ticket 03, with the same placement, label, icon and size.
- [ ] A confirmed Reset clears the options of the prompt on screen only. Its text and the other prompts stay.
- [ ] A switch that is on counts as a change, also at the default value. The button is disabled while every switch is off and every row has its default.
- [ ] After a Reset, the switches show off without a change of prompt or tab.
- [ ] The button is hidden on the built-in preset.
- [ ] **Add New Preset…** gives a preset with the text and options of Default, whichever preset is active. Its name field starts empty.
- [ ] Duplicate still copies the active Formaquestion preset, with its suggested name.
- [ ] Formaquestion presets keep their own store and do not join the table.
- [ ] Rendered tests cover each line above, at the existing Formaquestion Prompts tab seam.
- [ ] Frames of the Options tab with the button enabled and disabled: `.scratch/frames/formaquestion-options-reset-<state>-<theme>-<width>.png`, both themes, at a desktop and a mobile width.
- [ ] The help page on Formaquestion settings covers the Options Reset and the new start of **Add New Preset…**.
- [ ] Changelog fragment `docs-internal/changelog.d/prompt-preset-fields-04.md` covers both changes.

For you: open Formaquestion Settings, Prompts, and compare the Options footer with the one in Settings.
