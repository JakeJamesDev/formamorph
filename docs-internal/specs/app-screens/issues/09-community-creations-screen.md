# 09: Community Creations Screen

Status: ready-for-agent
Blocked by: 07, 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: follows the pattern and shell ticket 08 builds; the browser already has a page presentation and a host.

## What to build

Community Creations opens as a screen on the shared shell, with the menu hidden beneath. It keeps today's zoom, opens on the requested tab or listing, and closing it refreshes the library store's lists. Android back closes it. Profile, Sign In and the age gate open over it without closing it.

## Acceptance criteria

- [ ] Opening Community Creations hides the menu; closing it shows the library with downloaded items. App-shell test.
- [ ] Opens on the requested tab and on a requested listing. App-shell tests.
- [ ] Android back closes it. App-shell test.
- [ ] Profile, Sign In and the age gate open over it without closing it. App-shell test.
- [ ] The registry holds it as a screen.
- [ ] While the close zoom plays, the grid keeps its last rows and the pinned awaiting-review group stays, so nothing reflows; a reopen still draws the window before its cards. Today both test `open` and empty at the first frame of the close. App-shell or browser test, plus the close frames below.
- [ ] On open, when awaiting-review items are already known, the pinned group holds its place from the first frame (its cards, or skeletons of the same count), so nothing reflows when the cards arrive. Today the group waits for the grid to stop loading. Browser test, plus the open frames below.
- [ ] Refresh catalog does the same: the pinned group holds its place while the catalog reloads, and the grid shows a full page of skeletons. It runs through the same loading flag as the open. Browser test.
- [ ] The loading state draws a full page of skeleton tiles (the current page size: 12, or 10 in portrait), not a fixed four. Browser test at both sizes.
- [ ] Zoom frames match today's build in timing and origin, without today's close reflow: `.scratch/frames/community-zoom-open-*.png`, `.scratch/frames/community-zoom-close-*.png`, dark theme, 1280 wide, with at least one awaiting-review item.
- [ ] Changelog fragment written for the close reflow and the full-page skeletons.

For you: open and close Community Creations and check the zoom feels as it did.
