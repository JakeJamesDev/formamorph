# 01: Keep Specs on Leaf Imports

Status: ready-for-agent

**Parent:** [E2E Suite Recovery](../spec.md)

**Blocked by:** None.

## What to build

Every spec loads in Playwright again, and CI fails when one stops loading.

Move the values that `anonymous-likes.spec.ts`, `authoring-tour.spec.ts` and `opening-narration.spec.ts` read from `src/lib/devFixtures`, `src/lib/devFixtures/longSave`, `src/lib/likePrompt` and `src/lib/authoringTour/steps` into dependency-free modules (Q1). The app imports the same leaf files, so specs and app share one source. Where a spec needs a built object (`buildLongSave`), decide in the ticket whether to make the builder a leaf or to build the save in the page through the dev-router.

Add `npx playwright test --list` to the `check` job in `.github/workflows/ci.yml` (Q2).

## Acceptance criteria

- [ ] `npx playwright test --list` exits 0 and lists every spec file in `e2e/`.
- [ ] The three specs pass on both projects, or each failure is recorded for ticket 02 with its error.
- [ ] The CI step bites: reinstate one heavy import, show `--list` exits 1, then revert.
- [ ] No Vite define or JSON-import shim in `playwright.config.ts` or `e2e/`.
- [ ] Gates green; changelog fragment under 🛠️.
