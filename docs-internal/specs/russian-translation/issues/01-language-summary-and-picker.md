# 01: Language Summary And UI Language Picker

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Default. A clear-scope feature that the mounted Settings tests check; it builds the summary that tickets 02 and 09 read.

## What to build

A player can see and change the UI Language once a second language ships, and can tell a draft language from a reviewed one.

- **Build-time language summary:** per shipped language, whether it holds a draft string and its reviewed share. The build computes it with the catalog tooling's existing summary function and ships it as a small generated module. The app makes no request for it. This ticket owns the module; ticket 02 reads it.
- **The UI Language setting is visible** when more than English ships, and hidden with English only.
- **The picker** shows each language by its own name, the draft mark when the language holds a draft, and the reviewed share. English shows neither.
- Picking a language goes through the existing saved-choice path, which also tells the Electron shell.
- Picker text lives in the catalog. The i18n README's review-status section names the summary module.

## Acceptance criteria

- [x] A mounted Settings test with English plus a test language shows the setting; with English only it is hidden. (`SettingsModal.uiLanguage.test.tsx`: "shows the picker once…", "hides the picker while English…")
- [x] The picker shows the draft mark and the reviewed share from the summary, and neither for English. (same file: "marks a draft language…", "drops the draft mark…", "marks the generated test language…"; trigger shows the name alone)
- [x] A test proves the generated summary equals the tooling's summary for the test catalogs. (`languageSummary.test.ts`)
- [x] Picking a language changes the UI Language and stores the choice. (same Settings test: stores it, tells the shell, `i18n.language` follows; Device Language clears it)
- [x] Each test fails when its behavior is reverted. (mutation run: visibility check, draft mark, share, storing the choice, tooling summary, production roots all go red)
- [x] Frames: `.scratch/frames/01-picker-light.png` and `.scratch/frames/01-picker-dark.png` at 1280 px wide, with the test language shipped in the dev build. (Playwright, 1280×800)

## Landed

**Not verified:** nothing.

**For you:**
- The copy: label **App Language**, option **Device Language**, badge **AI Draft**, share "N% checked", and the info popover. See `.scratch/russian-translation-01/frames/01-picker-light.png`.
- The new look of a select option with a trailing badge and percent (`SelectItem`'s `aside` slot). Approve or redirect the pattern.
- The share rounds down, so 42.7% reads 42% and no unfinished language reads 100%.
- Dev only: a language folder added while the dev server runs joins the summary after a restart.
