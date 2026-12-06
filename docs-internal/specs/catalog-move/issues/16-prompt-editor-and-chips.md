# 16: Prompt Editor And Chips

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: The area edits prompt text. A chip label the player reads and the value a prompt gets are easy to confuse, and only the byte-equal test shows a wrong split.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the prompt components folder and the chip values library folder.

A chip has a label the player reads and a value the prompt gets. The label moves. The value stays as it is.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [x] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area. The guard is clean on the area; the spec review grepped every owned file for strings the guard cannot see. `game.promptEditor` per ruling Q-A; `editor` only for the two files the import trace proves editor-only.
- [x] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason. `npx eslint --report-unused-disable-directives` on the area: 0 errors.
- [x] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored. Linted from memory, so no file changed: JSX text (ChipOptionsDialog:407), expression (PromptField:771), prop (CodeArea:220), callback (VariableMenu:79), plain module (codeCardView:133), all-caps constant (OwnerHeading:11, `no-restricted-syntax`), editor file (PlaceholderPaletteBar:72).
- [x] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker. 74 files, 1103 tests green in 42.6 s; the gates' affected tests at prepare.
- [x] The prompt request test stays green. `GameViewer.uiLanguage.test.tsx`, 3 tests.
- [x] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [x] The guide gains each pattern this area needed and did not find there. Four additions in src/i18n/README.md, listed below.

For you: open a prompt in the prompt editor and open one chip's options. Both must read as before.

## Landed

**Strings moved:** 143 catalog strings, plural forms counted. 134 went to eager `game` (`game.promptEditor`: chipOptions 16, picker 18, toolbar 9, markdown 37, codeCard 25, field 4, resetCompare 9, openValue 6, chip 3, readOnly 2, owner 3, variable 3, missingChip 1). 9 went to `editor` (`placeholderField` 2, `placeholderPaletteBar` 7).

**Namespace trace (ruling Q-A):** an import walk from `src/main.tsx` that skips the World Editor, the managers, `src/components/editor/`, the Library's entity and dictionary editor modals and the dev screens still reaches 57 of the 59 owned source files. Settings, Formaquestion, the game view and the menu's feedback dialogs reach them through `PromptField`. Only `PlaceholderField.tsx` and `PlaceholderPaletteBar.tsx` are reached through the editor gate alone, so they write `editor`.

**Tests edited:** `eslint.literal-guard.test.ts` only: two new rows in "exempts %s with every line on", for the two new path exemptions. No assertion changed.

**Guard exemptions added:**
- `SAMPLE_WORLD`, a new path list that holds only `src/lib/chipValues/sampleScene.ts` (ruling Q-B).
- `src/components/prompt/DevChipOptions.tsx` in `DEV_ONLY`: `SettingsModal` renders it only under `import.meta.env.DEV`.
- Reasoned disables, each for a non-text string: the CodeMirror theme and card box CSS (`codeSession.ts`, one block), SVG attributes and path data (`codeQuickFix.ts`, `openValueShape.ts`), CSS selectors (`previewScrollSync.ts`), a CSS length (`openValueLayout.ts`), prompt variable tokens and clock style ids (`chipValues.ts`, one block), and ids: a control value, slot, side, split mode, tab, palette scope, Lexical node type, dictionary position, markdown action, link target and the `aria-keyshortcuts` key names.

**Default names moved:** none. The area writes no default name into stored data.

**Other changes:**
- `PanelShell.tsx` (ticket 05's file) returns focus through `button[data-edit-fullscreen]`. Both "Edit full screen" buttons carry that attribute.
- The open value chip's `mark` and pager `unit` were display words under a union type. They are now ids (`'pinned' | 'noValues'`, `'value' | 'pin'`), and `OpenValueChip` maps each id to its key.
- The markdown toolbar's colored highlighters read whole titles per color key (`Red Highlight`) through a switch. They no longer join `HIGHLIGHT_COLORS` labels.
- Guide: the namespace table row for 16 with its reason, the prompt editor as a known `game` case, `SAMPLE_WORLD`, a union-typed display word that still shows, and selecting by data attribute rather than by English label.

**Copy faults:**
- `game.promptEditor.variable.search` — "Search {{label}}" — code lowercases the level label (`level.label.toLowerCase()`), so a language cannot keep its own casing.
- `game.promptEditor.codeCard.allowedValuesMore_one` and `andMore_one` — "… and 1 more" — `more` is always 2 or more where the card cuts; both forms equal English `_other`. No fault in English. Listed so a translator knows `_one` is unreachable in practice.

**Text that stayed English, with its owner:**
- The sample world in `sampleScene.ts`: world content (Q15, ruling Q-B).
- Chip values, prompt variable tokens and headers inside tokens: prompt text (Q7).
- Tickets 19 to 21 (`src/lib`): `ACCESS_LABEL`, `TIMING_SHORT`, `NO_OWNERS_LABEL`, `EMPTY_MARK_LABEL`, the snippet labels in `codeSnippets`, the vocabularies' `label`, `holdsLabel`, `createLabel`, axis labels and help, and the `HIGHLIGHT_COLORS` labels (now read only for a class name). `ChipOptionsDialog`'s moot check compares the axis row names `'Only With'` and `'Stat Detail'`. Whoever moves those labels must switch it to compare axis ids in the same landing.
- Ticket 15: `PlaceholderOwnerPanel.tsx` renders "Open {OWNER_LABEL[kind]}", a joined fragment. `OWNER_LABEL` stays a constant with getters, so its import holds.
- `PanelShell`'s other selector, `button[aria-label="View full screen"]`, matches a label that the catalog now serves (`presetHeaderActions` / the preset header). Ticket 25 or that label's owner switches it to a data attribute.
- CodeMirror's built-in phrases (lint and autocomplete chrome) are not routed through the catalog. No ticket owns them yet.

**Not verified**
- The byte-equal prompt test is green, but flaky: "are byte-equal to English with thinking mode off" failed in the first prepare. Rate: 1 of 21 isolated runs on the branch, plus that prepare run under full-suite load; 0 of 13 on the main checkout. Symptom: in the test-language arm the tool-capability probe body is missing and the later calls carry `reasoning_effort`, so the English arm's probe result was still cached. No file on that screen changed beyond comments. Saved message: `ticket16-byte-equal-failure.txt` in the Catalog Move session notes folder. The harness fix goes to the user as a finding of the spec session.

**For you**
- Open a prompt in the prompt editor and open one chip's options. Both must read as before.
