# 09: Community Creations Screen

Status: ready-for-human
Blocked by: 07, 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Model rationale: follows the pattern and shell ticket 08 builds; the browser already has a page presentation and a host.

## What to build

Community Creations opens as a screen on the shared shell, with the menu hidden beneath. It keeps today's zoom, opens on the requested tab or listing, and closing it refreshes the library store's lists. Android back closes it. Profile, Sign In and the age gate open over it without closing it.

## Acceptance criteria

- [x] Opening Community Creations hides the menu; closing it shows the library with downloaded items. App-shell test. — `hides the menu while open, and shows the library with what was downloaded on close`.
- [x] Opens on the requested tab and on a requested listing. App-shell tests. — `opens on the requested tab`, `selects a requested tab while it is open, without closing`, `opens on a requested listing`.
- [x] Android back closes it. App-shell test. — `closes on Android back`.
- [x] Profile, Sign In and the age gate open over it without closing it. App-shell test. — `dialogs over Community Creations` (age gate: an account signed in from another tab).
- [x] The registry holds it as a screen. — every open in the App-shell file asserts `{ screen: 'community', dialog: null }`; `surfaceRouteReference.json` rows updated.
- [x] Escape runs the open screen's leave step when no layer sits above it, on every screen; over a dialog it closes only that dialog (T09-1). App-shell tests. — `Escape on Community Creations` (both cases), `asks about unsaved edits on Escape, and closes on Escape with none`; a guard-removed run fails both layer cases.
- [x] While the close zoom plays, the grid keeps its last rows and the pinned awaiting-review group stays, so nothing reflows; a reopen still draws the window before its cards. Today both test `open` and empty at the first frame of the close. App-shell or browser test, plus the close frames below. — e2e `opens and closes from the center over the library, holding the grid still`: tile count, pinned count and grid top equal across the five close frames; first commit of the reopen has no grid cards. With the bug reinstated it fails (pinned 2 → 0).
- [x] On open, when awaiting-review items are already known, the pinned group holds its place from the first frame (its cards, or skeletons of the same count), so nothing reflows when the cards arrive. Today the group waits for the grid to stop loading. Browser test, plus the open frames below. — same e2e: pinned group is 2 cards in the first commit and every open frame, grid top fixed. Cards, not skeletons: the skeletons were shorter and moved the grid.
- [x] Refresh catalog does the same: the pinned group holds its place while the catalog reloads, and the grid shows a full page of skeletons. It runs through the same loading flag as the open. Browser test. — e2e `holds the pinned group and a full page of skeletons while Refresh catalog reloads`.
- [x] The loading state draws a full page of skeleton tiles (the live page size: 15 at 1280 wide, 10 in portrait (T09-2)), not a fixed four. Browser test at both sizes. — e2e `draws a full page of skeleton tiles, then that many cards`, desktop and mobile projects.
- [x] Zoom frames match today's build in timing and origin, without today's close reflow: `.scratch/frames/community-zoom-open-*.png`, `.scratch/frames/community-zoom-close-*.png`, dark theme, 1280 wide, with at least one awaiting-review item. — 150 ms, center origin, library visible every frame; the same spec in reference mode against the pre-ticket build paints the same numbers.
- [x] Changelog fragment written for the close reflow and the full-page skeletons.

For you: open and close Community Creations and check the zoom feels as it did.

## Landed

**Not verified**
- Nothing unticked.

**For you**
- For you: open and close Community Creations and check the zoom feels as it did. Frames: `.scratch/app-screens-09/frames/community-zoom-open-*.png`, `.scratch/app-screens-09/frames/community-zoom-close-*.png`.
- Press Escape in the World Editor with unsaved edits: the unsaved prompt shows again, as the editor dialog did before ticket 08 (T09-1).

**Notes**
- `ScreensProvider` now holds a phase per screen (`phases`, `active`, `openScreen` / `closeScreen` / `zoomEnded(name)`, `useScreenLeaveRef`); ticket 10 builds on it. `ScreenShell` takes a required `onBack`, which Escape runs.
- No menu dialog stays open behind the browser: Open Listing closes the import review itself (`useComponentFileImport.tsx`), so the spec's open-modal question does not arise here.
- `e2e/community-browser.spec.ts` "keeps the first two tour steps on screen" fails on a stale title from before this ticket: the step is now "Worlds, Entities, Dictionaries, Avatars & Prompts".
