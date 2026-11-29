# 01: Effects Tab

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: the spec's Q1–Q5, Q7, Q9, Q10; Implementation Decisions except Group tree and Data shape.

Model rationale: a new list adapter and panel registry in the World Editor, plus every navigation path that pointed at the pinned row; many surfaces must move together.

## What to build

An author opens the World Editor and finds a **Combat** section after Content, holding an **Effects** tab, in Simple and Advanced mode. The tab lists every Effect with its duration. Selecting one shows it alone in the detail pane, split into **Profile**, **Changes** and **Scripts** (Scripts in Advanced only). The author can add, duplicate, delete, search and reorder Effects from the list. The detail tab stays put when the author selects another Effect.

The pinned Effects row leaves the Items list. Everything that opened it now opens the new tab: Find All Uses on an Effect script, the script rename reveal, the find bar, the Test Bench's Effect targets and the dev routes. In the item's After Use Effects hint, "Effects" links to the new tab. The list is flat; ticket 02 adds groups.

## Acceptance criteria

- [x] The Sections bar and desktop rail show Content, Combat, Vocabulary, Logic, with Effects under Combat, in both editor modes. (`worldEditorTabs.test.ts` group shapes; rail and Sections rows in `WorldEditor.tabNavigation.test.tsx`)
- [x] The Items list has no Effects row; Equipment and Currencies stay. (`WorldEditor.effectsTab.test.tsx`)
- [x] The Effects list adds, selects, duplicates, deletes, searches and reorders Effects; a new Effect is selected at once. (`EffectManager.test.tsx`, "the Effects list")
- [x] An Effect's panel shows Profile, Changes and Scripts with the Q5 fields; Scripts is hidden in Simple mode. (`EffectManager.test.tsx`, "splits the fields…")
- [x] The chosen detail tab stays open across a change of Effect. (`EffectManager.test.tsx`, "keeps the chosen tab…")
- [x] "Effects" in the After Use Effects hint opens the Effects tab. (`WorldEditor.effectsTab.test.tsx`)
- [x] Find All Uses on an Effect's script opens the Effects tab, selects the Effect and shows Scripts with the line. (`WorldEditor.effectsTab.test.tsx`)
- [x] The find bar opens the right Effect and detail tab for a match in an Effect field. (`WorldEditor.effectsTab.test.tsx`: Profile and Scripts hits)
- [x] The Test Bench's Effect targets and the script rename offer still reach the Effect. (Per Q12: no bench rule names an Effect; `effects` joined the reveal sections. Ticked against Find All Uses and the rename offer, which stays on the Name field.)
- [x] The `effects` tab and its three panel tabs have dev-router entries and surface labels, and the drift guards pass with them. (`devRouter.test.ts`, `docsCoverage.test.ts`, surface tests)
- [x] Each new guard fails when its bug returns (reinstate the pinned row; point the reveal at the Items tab). (Both reinstated and red; also the hint link, the find-bar sources and the history reveal)
- [x] The glossary's Effect entry and the wiki no longer place Effects in the Items tab; the wiki has an Effects page for the new tab. (`CONTEXT.md`, `docs/World-Editor-Effects.md`, Items, Scripts Reference, World Editor pages)
- [ ] The In Progress changelog entry for Effects says where Effects now live (fragment, not a direct edit).
- [x] Frames: `.scratch/frames/effects-tab-light.png` and `.scratch/frames/effects-tab-dark.png` at 1280 wide, and `.scratch/frames/effects-tab-mobile.png` at 390 wide, each with one Effect selected. (Playwright, `fixture=items`)

For you: the Effects tab on `#dev?modal=worldEditor&tab=effects`; check that Profile, Changes and Scripts split the fields the way you want.

## Landed

**Not verified**
- Changelog entry: no fragment, per Q15. The spec session rewrites the two In Progress lines that still name the Items tab.

**For you**
- For you: the Effects tab on `#dev?modal=worldEditor&tab=effects`; check that Profile, Changes and Scripts split the fields the way you want.
- The After Use Effects hint's wording and link, on an item's Effects tab (`#dev?modal=worldEditor&tab=items&subtab=effects&fixture=items`).
- Frames: `.scratch/effects-tab-01/frames/effects-tab-light.png`, `.scratch/effects-tab-01/frames/effects-tab-dark.png`, `.scratch/effects-tab-01/frames/effects-tab-mobile.png`.
