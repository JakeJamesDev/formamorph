# 04: Formaquestion Options Reset and Add New Preset

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. It copies the footer Reset of ticket 03 and the Add New Preset rule of ticket 01, and rendered tests check the result.

**What to build:** the Formaquestion Prompts tab gets the same Options Reset as Settings, and its **Add New Preset…** starts from Default (spec: Q9, Q11 to Q13; Actions, Reset).

- [x] The Options footer has the Reset button and confirm dialog of ticket 03, with the same placement, label, icon and size. (`PromptOptionsReset` reused; `RequestOptions.test.tsx`; frames)
- [x] A confirmed Reset clears the options of the prompt on screen only. Its text and the other prompts stay. ('clears the options of the prompt on screen alone', `RequestOptions.test.tsx`)
- [x] A switch that is on counts as a change, also at the default value. The button is disabled while every switch is off and every row has its default. ('a box switched on at the default enables it' and 'keeps a box on while its slider moves back', `RequestOptions.test.tsx`)
- [x] After a Reset, the switches show off without a change of prompt or tab. (boxes read unchecked without a view change, `RequestOptions.test.tsx`)
- [x] The button is hidden on the built-in preset. ('is hidden on the Default preset and on the Edit view', `RequestOptions.test.tsx`)
- [x] **Add New Preset…** gives a preset with the text and options of Default, whichever preset is active. Its name field starts empty. ('adds the Default texts and options', `FormaquestionPromptsTab.test.tsx`)
- [x] Duplicate still copies the active Formaquestion preset, with its suggested name. ('duplicates the active preset under its suggested name', `FormaquestionPromptsTab.test.tsx`)
- [x] Formaquestion presets keep their own store and do not join the table. (diff: `helpPresets.ts` only, no table change)
- [x] Rendered tests cover each line above, at the existing Formaquestion Prompts tab seam. (`RequestOptions.test.tsx` 20 pass, `FormaquestionPromptsTab.test.tsx` 26 pass)
- [x] Frames of the Options tab with the button enabled and disabled: `.scratch/frames/formaquestion-options-reset-<state>-<theme>-<width>.png`, both themes, at a desktop and a mobile width. (8 frames at 1280 and 390, both themes)
- [x] The help page on Formaquestion settings covers the Options Reset and the new start of **Add New Preset…**. (`docs/Formaquestion-Settings.md`)
- [x] Changelog fragment `docs-internal/changelog.d/prompt-preset-fields-04.md` covers both changes. (file present)

For you: open Formaquestion Settings, Prompts, and compare the Options footer with the one in Settings.

## Landed

The Formaquestion Prompts tab holds the row boxes now, so the footer can read them. The header Reset of the whole preset clears them too.

**Not verified**

- Nothing. Every criterion is ticked.

**For you**

- Open Formaquestion Settings, Prompts, and compare the Options footer with the one in Settings. Frame: `.scratch/prompt-preset-fields-04/frames/formaquestion-options-reset-enabled-dark-1280.png`.
