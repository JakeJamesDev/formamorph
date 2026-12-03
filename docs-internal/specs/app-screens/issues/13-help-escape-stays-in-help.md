# 13: Escape in Help Stays in Help

Status: ready-for-human
Source: backlog line 2026-12-01 (T09-1), picked as a hold on release 3.10.0 on 2026-12-03.
Blocks: release 3.10.0
Blocked by: none
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: low

## What to build

Escape typed in the Help window over a screen also runs that screen's back step. `src/components/ScreenShell.tsx` skips an Escape that is already handled, and Help does not mark its press handled. In Character Customization the press goes Back or aborts the entry. The press must act on Help only.

Confirmed in code 2026-12-03: `ScreenShell`'s `document` keydown listener checks only `defaultPrevented`. The 3.9.0 dialogs it replaced pass Escape through `ignoreLayerDismiss`, which ignores a press from the shielded layer. `inShieldedLayer(event.target)` is the same check for the shell. Formaquestion Q37 stands: Escape does nothing to the window itself.

`e2e/formaquestion.spec.ts` "Escape from the window closes the dialog" (2026-10-01) contradicts the dialog rule that landed on 2026-10-11 (9256420a6). Run it first and report it; correct it only if it is red for that reason.

## Acceptance criteria

- [x] Escape typed in Help over the World Editor, Community Creations and Character Customization leaves the screen where it was. App-shell tests, red before the fix. — `App.helpEscape.shell.test.tsx`, "leaves the screen and Help where they were" x3; all three red with the guard off.
- [x] Escape on a screen with Help open but focus in the screen still follows T09-1. Existing tests stay green. — same file, "runs the back step when focus is in the screen" x3; the existing shell tests run in the prepare gates.
- [x] What Escape does in Help with no screen behind it does not change. — only an open shell holds the listener; the e2e "Escape from the window" ends with no dialog open and the window unchanged.
- [x] No changelog entry: the shell is not in 3.9.0. — no fragment.

## Landed

`ScreenShell` ignores an Escape from the shielded layer. The check also covers the toasts host, as `ignoreLayerDismiss` did for the 3.9.0 dialogs.

The dialog rule (9256420a6) is that Escape in Help leaves dialogs open. Two tests in `e2e/formaquestion.spec.ts` still expected the older rule and were red at that assertion before the fix:

- "Escape from the window closes the dialog" now expects Settings to stay open, and is renamed to say so.
- "a closing alert dialog does not take focus from the window" (release session ruling) now expects the alert to stay open on Escape. A scripted Cancel click then closes it with focus in Help. It is red at the focus assertion with `keepLayerFocus` off.

Both pass with a 45 s expect timeout, run once on desktop. At the default 5 s they time out in setup here, because a cold dev server is still loading the guide. The timeout is unchanged (ruling).

**Not verified**

- The rest of `e2e/formaquestion.spec.ts`: not run.
- The two e2e tests green at the default timeout: the cold start ends them in setup.

**For you**

- Open Help over the World Editor, type in its search field and press Escape: the editor stays.

**Left alone**

- `src/managers/LocationCanvas.tsx`: Escape in Help still ends map picking, and from a non-editable Help control clears the map selection. Both are older than this ticket.
