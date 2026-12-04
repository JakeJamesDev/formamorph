# 05: Electron Shell Language

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It carries a `For you:` line (a native dialog in the packaged desktop app), which the gates cannot cover.

## What to build

The desktop shell's own dialogs follow the same language as the app.

- The main process picks its language with ticket 02's rule. Its device list is the operating system's preferred-language list.
- The app sends its saved choice to the main process when the choice changes. The main process keeps a copy on disk and reads it at start, so a dialog that opens before any window exists follows it.
- The shell has its own namespace. Move one native dialog to it as the proof case.
- Menu items that Chromium labels itself stay as they are.
- The shell passes the operating system's regional-format locale to the app, for ticket 03's device region. If ticket 03 has not landed, expose the value and leave it unused.

## Acceptance criteria

- [x] With no saved copy, the dialog text follows the first shipped language in the operating system's list, else English. `shellLanguage.test.mjs` "the shell language with no saved copy".
- [x] With a saved copy, the dialog text follows it over the operating system's list. `shellLanguage.test.mjs` "follows the copy over the operating system list"; a corrupt or malformed copy reads as none.
- [x] A choice changed in the app reaches the main process and is on disk after the change, shown by a test of the message path. `shellLanguage.bridge.test.mjs`: the app's `setUiLanguage` through the real preload to the main handler and the file; a malformed value is ignored.
- [x] A dialog built before any window exists reads the saved copy, shown by a test that builds it with no window. `shellLanguage.test.mjs` "a dialog with no window": the leave prompt with `win = null`, the launcher-profile read of a handoff start, and the shell text created at the top level of `main.cjs` before the handoff notice.
- [x] The proof dialog shows the test-only language's text in a test, and English in the default case. `shellLanguage.test.mjs` and `leavePrompt.test.mjs`.
- [x] The shell reads its catalog without the web bundler. Name how the packaged app finds the file. `electron-builder.yml` `files` ships `src/i18n/locales/*/shell.json`; `shellLanguage.cjs` reads `<app>/src/i18n/locales/<lang>/shell.json` by the same relative path inside `app.asar`. `builderConfig.test.mjs` fails without the glob. A hand-packed asar run in Electron 42 loaded i18next and showed the English prompt.
- [x] The developer guide says how shell text differs from app text. `src/i18n/README.md` "The desktop shell".

For you: in the desktop build, trigger the proof dialog and confirm it reads as before in English.

## Landed

**Not verified**

- None of the criteria. The proof dialog was not opened in a full desktop build.

**For you**

- For you: in the desktop build, trigger the proof dialog and confirm it reads as before in English.
- Ticket 03: the shell's regional-format locale is `window.formamorphDesktop.regionLocale`, a tag string, empty when unknown.
- The launcher handoff notice (`electron/launcherHandoff.cjs`) and the spelling items in `electron/contextMenu.cjs` still hold English text outside the catalog.
