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
- [ ] Zoom frames match today's build: `.scratch/frames/community-zoom-open-*.png`, `.scratch/frames/community-zoom-close-*.png`, dark theme, 1280 wide.

For you: open and close Community Creations and check the zoom feels as it did.
