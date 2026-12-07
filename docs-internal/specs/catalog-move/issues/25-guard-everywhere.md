# 25: Guard Everywhere

Status: ready-for-agent
Blocked by: 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the lint scope for the whole repo. A wrong scope turns every gate run red or lets inline text back in with no signal.

## What to build

The guard covers each whole surface, with no area list.

- Replace the per-ticket lines with the three surfaces: the game app, the account site, the Electron shell.
- Narrow the error-callee exemption so that the guard sees the message of an error class whose message the player reads (`WrittenImportError`). Move what it then finds.
- Move what the guard still finds. A file that no ticket owned is this ticket's.
- A UI Language change shows at once on every screen. Three screens memoize catalog text on their data only and keep the old language: the contest sections, the undo History rows, and the unnamed Location name on the map. Fix each one, and search for the same pattern in the rest of the three surfaces.
- A lazy namespace that fails to load does not show raw keys. The gate retries the load, then shows an error state with a retry control.
- Close the callback hole (ticket 24 finding). An exempt callee exempts every string under its call, the body of a callback included: with `on`, `once`, `off`, `get`, `has`, `delete` in the developer callees, `contents.on('x', () => dialog.showMessageBox(win, { title: 'Stopped Working' }))` lints clean. The same holds for a `.get(key, () => …)` factory and a `replace(re, () => '…')`. The exemption must cover the direct arguments of the call only, not a function body inside them. Then move what the guard finds in every area. A test row pins the handler case.
- A catalog test compares the named tags of every key between each language and English. A language that drops or misspells a tag fails it.
- The spec has a "Work that ticket NN left for its owners" block per ticket. Every line that names ticket 25 is this ticket's work.
- **Wait for Translation Corrections ticket 09** before the old check goes. That ticket moves its effort's screens from the old check's list to a line of its own in the guard. If the old check's list still holds an area, stop and report.
- Remove the old hardcoded-string check, its config, its fixtures and its guide section. Remove its dependency if nothing else uses it.
- Write the final exemption list into the spec: developer-only paths, staff-only paths, and each exemption rule with its reason.
- The guide describes one guard.

## Acceptance criteria

- [ ] The lint passes on all three surfaces with no area list.
- [ ] A new file with inline text anywhere in the three surfaces fails the lint. Prove it in one place per surface, then remove the file.
- [ ] The old check is gone, and the lint and the changed-file lint run without it.
- [ ] The catalog test of each surface passes, and no key is unused.
- [ ] A test changes the UI Language on each of the three memoized screens and reads the new language with no data change. It fails on the code before the fix.
- [ ] A test fails a lazy namespace load: the gate retries, and on a second failure it shows the error state and no raw key.
- [ ] The spec lists every exempt path and rule.
- [ ] The whole-repo lint time before and after, from one session.
- [ ] The Landed section reports the strings this ticket moved and the files they were in.

For you: nothing a player sees.
