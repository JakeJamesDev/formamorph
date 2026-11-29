# 10: Supporter Mascot Refusal

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Sonnet at medium: one sync path that must surface an existing refusal through the existing Update UI.

## What to build

A Supporter Mascot whose card is in a newer format than this app reads shows the needs-version state with Update, the same as every other refused content. Today its sync only logs the refusal, and the player sees nothing (story 4).

Found by the close review and ticket 05's Landed notes.

## Acceptance criteria

- [ ] A Supporter Mascot sync that meets a newer card format offers Update to the player, with "Requires X.Y.Z" or "Update Required"
- [ ] The current mascot stays in use, and nothing newer is stored
- [ ] Reinstating the bug (refusal only logged) fails the test
