# 13: Escape in Help Stays in Help

Status: ready-for-agent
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

- [ ] Escape typed in Help over the World Editor, Community Creations and Character Customization leaves the screen where it was. App-shell tests, red before the fix.
- [ ] Escape on a screen with Help open but focus in the screen still follows T09-1. Existing tests stay green.
- [ ] What Escape does in Help with no screen behind it does not change.
- [ ] No changelog entry: the shell is not in 3.9.0.
