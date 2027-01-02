# 13: World Editor Helper Prompts

Status: ready-for-human
Blocked by: 12 — Item Description Prompt
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment: it turns three buttons into split buttons and writes their copy.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Helper prompts"; Q14, Q18, Q19, Q21, Q23, Q28 and Q29)

## What to build

An author edits the summary, player description and AI description prompts from the buttons that use them.

- Each generate button becomes a split button, as in screen 7 of the [mock](../mock.html). It has the look of the Markdown toolbar's split buttons. The face generates, as today.
- The arrow opens a menu with Edit Prompt and Options. Both open one dialog, each on its own page. The pages are built from the components that Settings uses.
- The three prompts are part of the active Prompt Preset. With a built-in preset, the dialog is read-only and offers Duplicate.
- The two description prompts send as `playerDescription` and `aiDescription`. Older usage data keeps its name in the cost breakdown.
- One prompt serves characters and places. **Subject** fills in "this character" or the place wording. **Subject Details** fills in what to cover. Subject is the chip that the image tag prompt has.
- The prompts no longer force reasoning off. Their reasoning option ships off. Image tags keep reasoning off.
- A `## ` heading in a message is a chip Header with its format set to Markdown, as ticket 12 does it. A plain label is Prepend text. Neither is restyled (Q37).
- An empty prompt disables the face, with a tip that says why. The arrow stays on, also while a request runs.
- Build the split button so that ticket 14 can use it for image tags.
- The buttons still send only the author's text as the user message.
- Changing a prompt here does not mark the world as changed.
- Add a dev route for the dialog. Update the wiki pages on entities, locations and prompts.

## Acceptance criteria

- [x] With default settings, each request equals the recorded one for a character and a place, apart from its type. (`requestRecording.test.tsx`: the four description requests differ in their type alone)
- [x] An edit in the dialog is saved to the active preset and used by the next click of the button. (`AiGenerateButton.prompt.test.tsx`, "is saved to the active preset by an edit in the dialog…" and "each button"; typed text was checked in the app)
- [x] Each of the three prompts keeps its own endpoint and options. (`SettingsContext.helperPrompts.test.tsx`, "gives … its own endpoint and options")
- [x] With default options, each request keeps the samplers, reasoning setting and endpoint of today. The recording from ticket 01 does not hold these, so this needs its own test. (`SettingsContext.helperPrompts.test.tsx`, "sends … with its shipped options")
- [x] With a built-in preset, the text can't be changed, and Duplicate opens the copy for editing. (`AiGenerateButton.prompt.test.tsx`, "locks the text, and Duplicate opens the copy for editing")
- [x] An empty prompt disables the face and no request is sent. The arrow still opens the dialog. (`AiGenerateButton.prompt.test.tsx`, "sends nothing while it is empty…")
- [x] The menu works with the keyboard, and Escape closes the menu and nothing else. (`AiGenerateButton.prompt.test.tsx`, "moves through the menu with the arrow keys…"; also in the app, in the World Editor and the library's entity editor)
- [x] Both halves of the button stay in place when the dialog closes and while a request runs. (measured in the app at 1280 and 390 px: the same boxes before, after the dialog closes and while a request runs)
- [x] Frames in both themes at a desktop and a mobile width: `.scratch/frames/helper-prompt-<theme>-<width>.png`. (`helper-prompt-<theme>-<width>.png`; `helper-menu-`, `helper-options-` and `helper-running-` are beside them)

For you: read the menu and the dialog in the World Editor, on an entity's descriptions.

## Landed

**The preset file grew.** It holds three new texts, `descriptionSummaryPrompt`, `playerDescriptionPrompt` and `aiDescriptionPrompt`, and keys for the three request types in its option maps. It stays format 3, which is unreleased. World and save files do not change.

- **The arrow shows in Advanced mode only** (Q39). The library's entity editor always counts as Advanced. The saved prompt and options apply in both modes.
- **No placement step.** These requests always used the active endpoint, so a preset without the new fields sends what it sent before.
- **The option rows and the preset lock moved out of Settings**, to `usePromptOptionRows.ts` and `usePresetLock.ts`. Settings and the dialog use the same code.
- **The cost breakdown names "Description Summary" as "AI-Facing Summary" now**, to match the button. `descriptionBridge` keeps its name for older usage data.
- **`bridge-probe.mjs`** reads the new prompts. It was started without a server to prove that it loads them.

**For ticket 14**
- `ToolbarSplitButton` takes the face's props, `menu` (one row: Edit Prompt), `menuLabel` and `arrowRef`. `PromptedFace` in `AiGenerateButton.tsx` shows the use. The `tags` mode is the one that still draws a plain `ToolbarFace`.
- `HelperPromptDialog` takes `label`, the open state, `page` and `returnFocusRef`. Leave out `optionsKind` and it draws no tabs and no Options page. Its children are one or more `HelperPromptEditor`s, so the tag prompt and its user message are two of them.
- `promptEmpty` skips image tags today. Decide there what an empty tag prompt does.

**Not verified**
- No request went to a live model. The request text is unchanged, so there are no probe numbers.

**For you**
- Read the menu and the dialog in the World Editor, on an entity's descriptions.
- Deploy the server before the app release. It must accept `playerDescription` and `aiDescription` (ticket 02).

**Left for later**
- On a 390 px screen in Advanced mode, the entity panel's nine-tab strip is wider than the panel. The last tab is cut off, and focus can scroll the panel sideways. It is not from this ticket.

**Mutation check**
- M1 test: leaves the image tag button on the image tag prompt
- M2 known-debt: dev routes only. All three were opened in the app.
- M3 same-behavior: these requests run outside play, so no status line reads the entry.
- M4 known-debt: the verbatim turns field on line 26 had no test before. It moved here unchanged, and these prompts do not show it.
- M5 known-debt: line 41 is the pinned endpoint hint, which moved here unchanged. `SettingsModal.promptAttachments.test.tsx` reaches line 58.
- M6 test: moves through the menu with the arrow keys, and Escape closes the menu alone
- M7 same-behavior: the button is already disabled without text and during a request.
- M8 test: shows no read-only notice under a preset of your own
- M9 test: routes its own prompt to the endpoint the author picks
- M10 tested-elsewhere: src/components/modals/SettingsModal.promptAttachments.test.tsx
- M11 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M12 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M13 test: keeps clicks in the dialog from the field around the button
- M14 tested-elsewhere: src/components/modals/SettingsModal.optionsReset.test.tsx
- M15 test: routes its own prompt to the endpoint the author picks
- M16 known-debt: no test reads when the endpoint row probes its server. The line moved here unchanged.
- M17 tested-elsewhere: src/components/modals/SettingsModal.promptAttachments.test.tsx
- M18 test: saves a change for its own prompt, and Reset takes it back
- M19 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M20 test: saves a change for its own prompt, and Reset takes it back
- M21 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M22 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M23 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M24 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M25 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M26 test: saves a repetition penalty for its own prompt
- M27 test: saves a repetition penalty for its own prompt
- M28 test: saves a repetition penalty for its own prompt
- M29 test: saves a repetition penalty for its own prompt
- M30 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M31 tested-elsewhere: src/components/modals/SettingsModal.promptOptions.test.tsx
- M32 test: shows its chips by name in the Compare window
- M33 test: offers no Reset under a built-in preset
- M34 test: saves a change for its own prompt, and Reset takes it back
- M35 test: saves a change for its own prompt, and Reset takes it back
- M36 test: keeps clicks in the dialog from the field around the button
- M37 test: keeps clicks in the dialog from the field around the button
- M38 test: saves a change for its own prompt, and Reset takes it back
- M39 same-behavior: the button's own `aria-label` wins over the tip's name.
- M40 test: moves through the menu with the arrow keys, and Escape closes the menu alone
- M41 same-behavior: opening the menu always sets it to false before anything reads it.
- M42 test: gives focus back to the arrow when the menu closes after an earlier pick
- M43 bar-forbids: a group label. The line changed only in its list of types.
- M44 same-behavior: the dialog has no trigger of its own, so the focus call on the same line decides.
- M45 known-debt: the verbatim turns field on line 26 had no test before. It moved here unchanged, and these prompts do not show it.
