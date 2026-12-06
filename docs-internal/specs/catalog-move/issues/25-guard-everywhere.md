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
- **Wait for Translation Corrections ticket 09** before the old check goes. That ticket moves its effort's screens from the old check's list to a line of its own in the guard. If the old check's list still holds an area, stop and report.
- Remove the old hardcoded-string check, its config, its fixtures and its guide section. Remove its dependency if nothing else uses it.
- Write the final exemption list into the spec: developer-only paths, staff-only paths, and each exemption rule with its reason.
- The guide describes one guard.

## Acceptance criteria

- [ ] The lint passes on all three surfaces with no area list.
- [ ] A new file with inline text anywhere in the three surfaces fails the lint. Prove it in one place per surface, then remove the file.
- [ ] The old check is gone, and the lint and the changed-file lint run without it.
- [ ] The catalog test of each surface passes, and no key is unused.
- [ ] The spec lists every exempt path and rule.
- [ ] The whole-repo lint time before and after, from one session.
- [ ] The Landed section reports the strings this ticket moved and the files they were in.

For you: nothing a player sees.
