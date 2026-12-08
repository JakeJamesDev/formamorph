# 01: Keep Specs on Leaf Imports

Status: ready-for-human

**Parent:** [E2E Suite Recovery](../spec.md)

**Blocked by:** None.

## What to build

Every spec loads in Playwright again, and CI fails when one stops loading.

Move the values that `anonymous-likes.spec.ts`, `authoring-tour.spec.ts` and `opening-narration.spec.ts` read from `src/lib/devFixtures`, `src/lib/devFixtures/longSave`, `src/lib/likePrompt` and `src/lib/authoringTour/steps` into dependency-free modules (Q1). The app imports the same leaf files, so specs and app share one source. Where a spec needs a built object (`buildLongSave`), decide in the ticket whether to make the builder a leaf or to build the save in the page through the dev-router.

Add `npx playwright test --list` to the `check` job in `.github/workflows/ci.yml` (Q2).

## Acceptance criteria

- [x] `npx playwright test --list` exits 0 and lists every spec file in `e2e/`. 1,416 tests in 99 files.
- [x] The three specs pass on both projects, or each failure is recorded for ticket 02 with its error. 12 passed, 1 skipped; the 5 failures are in ticket 02's "Load-fixed specs" table.
- [x] The CI step bites: reinstate one heavy import, show `--list` exits 1, then revert. `opening-narration` back on `src/lib/devFixtures`: exit 1, 0 tests; reverted: exit 0.
- [x] No Vite define or JSON-import shim in `playwright.config.ts` or `e2e/`. Values that are not plain constants are read in the page (Q8).
- [x] Gates green; changelog fragment under 🛠️. Review gates 3/3 green (104 s); fragment `e2e-suite-recovery-01.md`.

## Landed

**Not verified:** the CI step on a hosted runner; it runs on the next push.

**For you:** nothing to judge by eye. The full run in ticket 02 is the next check.
