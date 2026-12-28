# 03: Reset for Prompt Options

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles which rows clear and when the button is disabled, the look copies the Reset of the text tab, and rendered tests check each row rule.

**What to build:** a **Reset** button in the footer of a prompt's Options in Settings, and a preset Reset that also clears **Tuning** and **Endpoint Routing** (spec: Q6, Q10 to Q13; Reset, Copy and docs).

**Shared pieces this ticket owns:** the footer Reset button with its confirm dialog and its strings. Ticket 04 reuses them.

Preset Reset:

- [ ] Reset on a preset clears text, Tuning and Endpoint Routing in one edit. The text returns to the default in the preset's own style. Name, Overview, Tool switches and the link stay.
- [ ] Its dialog uses the text of Q10.
- [ ] A preset Reset that changes only endpoints leaves a linked preset unedited. One that clears tuning marks it as edited.

Options Reset:

- [ ] The button sits in the modal footer at the right edge. It uses the label, icon, size and confirm behavior of the Reset in the Reset and Compare pair. It has no Compare.
- [ ] The Options panel and the Reset read one list of the rows that show. The list decides what is cleared and whether the button is enabled.
- [ ] A confirmed Reset clears the rows on screen for that prompt, Endpoint included. Other prompts and hidden rows keep their values.
- [ ] A row's default is that prompt's shipped setting, as the spec's Reset section states. On an untouched Narration the button is disabled. With reasoning switched off, or attachments switched off, it is enabled and turns the switch on again.
- [ ] A switch that the endpoint locks on does not enable the button by its position. A route to a deleted endpoint counts as Use Active Endpoint.
- [ ] A reasoning row that appears after the Endpoint clears keeps its value, and the button stays enabled when that value is not the default. A reasoning level or budget that does not show keeps its value and does not enable the button.
- [ ] Clearing a row also drops the value that a switched-off row remembers.
- [ ] The button is hidden on a built-in preset.
- [ ] The dialog names the prompt. Cancel changes nothing.
- [ ] An Options Reset that clears only the Endpoint leaves a linked preset unedited. One that clears tuning marks it as edited.
- [ ] Frames of the Options tab with the button enabled and disabled: `.scratch/frames/options-reset-<state>-<theme>-<width>.png`, both themes, at a desktop and a mobile width.
- [ ] All four locales hold the new strings.
- [ ] The help page on prompts covers both Resets. The design system's preset header page gains the Options Reset placement and state.
- [ ] Changelog fragment `docs-internal/changelog.d/prompt-preset-fields-03.md` covers the Options Reset, and says that a preset Reset also clears options and endpoints.

Out of this ticket: the Formaquestion Prompts tab (04). A Compare for options is out of scope.

For you: open Settings, Prompts, a prompt's Options on one of your presets. Change two rows, then use Reset.
