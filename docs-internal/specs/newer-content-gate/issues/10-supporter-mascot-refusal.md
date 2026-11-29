# 10: Supporter Mascot Refusal

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Sonnet at medium: one sync path that must surface an existing refusal through the existing Update UI.

## What to build

A Supporter Mascot whose card is in a newer format than this app reads shows the needs-version state with Update, the same as every other refused content. Today its sync only logs the refusal, and the player sees nothing (story 4).

Found by the close review and ticket 05's Landed notes.

## Acceptance criteria

- [x] A Supporter Mascot sync that meets a newer card format offers Update to the player, with "Requires X.Y.Z" or "Update Required" — Mascot tab line for both refusal paths (426 and a newer card in a 200): `supporterContent.test.ts`, `FormaquestionMascotTab.supporter.test.tsx`
- [x] The current mascot stays in use, and nothing newer is stored — gate before `cache.replaceItem`; stored keys stay `excl@1`
- [x] Reinstating the bug (refusal only logged) fails the test — removed the tab line: 2 tests red

## Landed

- The Mascot download alone sets `ownsUpdateRefusal` on its request, so a background 426 raises no dialog (Q70). Every other request keeps it.
- Preview at 1280x800: the preset picker rect was `270,163,611,40` with and without the line. At 375 wide the line and Update fit the row. Frame: `.scratch/newer-content-gate-10/frames/mascot-tab-newer.jpg`.

**Not verified**

- A live 426 from a running server. The tests use a fake route with the body shape of the server's `formatGate.js`.

**For you**

- Judge the line under the preset picker in Formaquestion Settings, Mascot tab (see the frame).
