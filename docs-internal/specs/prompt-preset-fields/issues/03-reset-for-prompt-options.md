# 03: Reset for Prompt Options

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles which rows clear and when the button is disabled, the look copies the Reset of the text tab, and rendered tests check each row rule.

**What to build:** a **Reset** button in the footer of a prompt's Options in Settings, and a preset Reset that also clears **Tuning** and **Endpoint Routing** (spec: Q6, Q10 to Q13; Reset, Copy and docs).

**Shared pieces this ticket owns:** the footer Reset button with its confirm dialog and its strings. Ticket 04 reuses them.

Preset Reset:

- [x] Reset on a preset clears text, Tuning and Endpoint Routing in one edit. The text returns to the default in the preset's own style. Name, Overview, Tool switches and the link stay. *Verified:* `SettingsContext.presetFields.test.tsx`, "SettingsContext: reset".
- [x] Its dialog uses the text of Q10. *Verified:* The string is in `settings.json` as `resetPromptPresetConfirm`.
- [x] A preset Reset that changes only endpoints leaves a linked preset unedited. One that clears tuning marks it as edited. *Verified:* `SettingsContext.presetFields.test.tsx`, "SettingsContext: reset".

Options Reset:

- [x] The button sits in the modal footer at the right edge. It uses the label, icon, size and confirm behavior of the Reset in the Reset and Compare pair. It has no Compare. *Verified:* `PromptResetButton` draws both buttons. The frames show the right edge.
- [x] The Options panel and the Reset read one list of the rows that show. The list decides what is cleared and whether the button is enabled. *Verified:* One `optionRows` object in `SettingsModal.tsx` feeds the panel and `promptOptionRows.ts`.
- [x] A confirmed Reset clears the rows on screen for that prompt, Endpoint included. Other prompts and hidden rows keep their values. *Verified:* `SettingsModal.optionsReset.test.tsx`: clears shown rows, keeps hidden rows.
- [x] A row's default is that prompt's shipped setting, as the spec's Reset section states. On an untouched Narration the button is disabled. With reasoning switched off, or attachments switched off, it is enabled and turns the switch on again. *Verified:* `SettingsModal.optionsReset.test.tsx`: untouched Narration, switched-off reasoning and attachments.
- [x] A switch that the endpoint locks on does not enable the button by its position. A route to a deleted endpoint counts as Use Active Endpoint. *Verified:* `SettingsModal.optionsReset.test.tsx`: locked switch and deleted route.
- [x] A reasoning row that appears after the Endpoint clears keeps its value, and the button stays enabled when that value is not the default. A reasoning level or budget that does not show keeps its value and does not enable the button. *Verified:* `SettingsModal.optionsReset.test.tsx`: appearing reasoning row, hidden level and budget.
- [x] Clearing a row also drops the value that a switched-off row remembers. *Verified:* `SettingsModal.optionsReset.test.tsx`: the clear test compares the stored maps.
- [x] The button is hidden on a built-in preset. *Verified:* `SettingsModal.optionsReset.test.tsx`: built-in preset.
- [x] The dialog names the prompt. Cancel changes nothing. *Verified:* `SettingsModal.optionsReset.test.tsx`: dialog text and Cancel.
- [x] An Options Reset that clears only the Endpoint leaves a linked preset unedited. One that clears tuning marks it as edited. *Verified:* `SettingsModal.optionsReset.test.tsx`: linked preset cases.
- [x] Frames of the Options tab with the button enabled and disabled: `.scratch/frames/options-reset-<state>-<theme>-<width>.png`, both themes, at a desktop and a mobile width. *Verified:* 8 frames from one Playwright run, at widths 1280 and 390.
- [x] All four locales hold the new strings. *Verified:* `game.json` and `settings.json` in en, de, es and ru.
- [x] The help page on prompts covers both Resets. The design system's preset header page gains the Options Reset placement and state. *Verified:* `docs/Prompts.md` and "Pattern: Preset Header" in `docs/Design-System.md`.
- [x] Changelog fragment `docs-internal/changelog.d/prompt-preset-fields-03.md` covers the Options Reset, and says that a preset Reset also clears options and endpoints. *Verified:* The fragment has one Prompts entry that names both.

Out of this ticket: the Formaquestion Prompts tab (04). A Compare for options is out of scope.

For you: open Settings, Prompts, a prompt's Options on one of your presets. Change two rows, then use Reset.

## Landed

**Not verified**

- The German, Spanish and Russian strings are drafts. No native reader checked them.
- The button was not tried on a touch device. The 390 frames are a desktop browser at that width.

**For you**

- For you: open Settings, Prompts, a prompt's Options on one of your presets. Change two rows, then use Reset.
- Frames, enabled and disabled: `.scratch/prompt-preset-fields-03/frames/options-reset-enabled-dark-1280.png`, `.scratch/prompt-preset-fields-03/frames/options-reset-disabled-light-390.png`.
