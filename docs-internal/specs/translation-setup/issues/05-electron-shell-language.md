# 05: Electron Shell Language

Status: ready-for-agent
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

- [ ] With no saved copy, the dialog text follows the first shipped language in the operating system's list, else English.
- [ ] With a saved copy, the dialog text follows it over the operating system's list.
- [ ] A choice changed in the app reaches the main process and is on disk after the change, shown by a test of the message path.
- [ ] A dialog built before any window exists reads the saved copy, shown by a test that builds it with no window.
- [ ] The proof dialog shows the test-only language's text in a test, and English in the default case.
- [ ] The shell reads its catalog without the web bundler. Name how the packaged app finds the file.
- [ ] The developer guide says how shell text differs from app text.

For you: in the desktop build, trigger the proof dialog and confirm it reads as before in English.
