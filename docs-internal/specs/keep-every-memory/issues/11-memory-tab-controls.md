# 11: Pin And Forget Controls In Both Memory Views

Status: wontfix
Status note: superseded by [Remove the Milestone Selector](../../remove-milestone-selector/spec.md) (2026-12-18).
Blocked by: 10
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

UI change with a layout rule.

## What to build

Every turn memory in the Memory tab and Manage Memories shows Pin and Forget, with Clear Pin in its own slot (Q6, Q15).

- The slots are fixed. Using one never moves another, and an unavailable control keeps its space.
- Player-written memories keep their current controls.
- The "Let the Story Decide" wording goes. The **Let Go** filter holds forgotten memories.
- Follow the Design System and its showcase. Ask the user before any new visual pattern. Copy follows the Writing Guide.
- The Memory page's steps and control table match.

## Acceptance criteria

- [ ] Slot positions on a row, measured in every pin state and both views, do not change
- [ ] Forgetting, pinning and clearing a memory change what rides in the next request, as the context view shows
- [ ] Frames `.scratch/frames/memory-tab.png` and `.scratch/frames/manage-memories.png`, light and dark, at desktop and mobile widths
- [ ] The Memory page and help topics match

For you: whether Pin and Forget read clearly in the Memory tab (open a game, side panel, Memory)
