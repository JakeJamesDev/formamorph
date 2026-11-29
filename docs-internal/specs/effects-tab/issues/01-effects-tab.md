# 01: Effects Tab

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Spec: the spec's Q1–Q5, Q7, Q9, Q10; Implementation Decisions except Group tree and Data shape.

Model rationale: a new list adapter and panel registry in the World Editor, plus every navigation path that pointed at the pinned row; many surfaces must move together.

## What to build

An author opens the World Editor and finds a **Combat** section after Content, holding an **Effects** tab, in Simple and Advanced mode. The tab lists every Effect with its duration. Selecting one shows it alone in the detail pane, split into **Profile**, **Changes** and **Scripts** (Scripts in Advanced only). The author can add, duplicate, delete, search and reorder Effects from the list. The detail tab stays put when the author selects another Effect.

The pinned Effects row leaves the Items list. Everything that opened it now opens the new tab: Find All Uses on an Effect script, the script rename reveal, the find bar, the Test Bench's Effect targets and the dev routes. In the item's After Use Effects hint, "Effects" links to the new tab. The list is flat; ticket 02 adds groups.

## Acceptance criteria

- [ ] The Sections bar and desktop rail show Content, Combat, Vocabulary, Logic, with Effects under Combat, in both editor modes.
- [ ] The Items list has no Effects row; Equipment and Currencies stay.
- [ ] The Effects list adds, selects, duplicates, deletes, searches and reorders Effects; a new Effect is selected at once.
- [ ] An Effect's panel shows Profile, Changes and Scripts with the Q5 fields; Scripts is hidden in Simple mode.
- [ ] The chosen detail tab stays open across a change of Effect.
- [ ] "Effects" in the After Use Effects hint opens the Effects tab.
- [ ] Find All Uses on an Effect's script opens the Effects tab, selects the Effect and shows Scripts with the line.
- [ ] The find bar opens the right Effect and detail tab for a match in an Effect field.
- [ ] The Test Bench's Effect targets and the script rename offer still reach the Effect.
- [ ] The `effects` tab and its three panel tabs have dev-router entries and surface labels, and the drift guards pass with them.
- [ ] Each new guard fails when its bug returns (reinstate the pinned row; point the reveal at the Items tab).
- [ ] The glossary's Effect entry and the wiki no longer place Effects in the Items tab; the wiki has an Effects page for the new tab.
- [ ] The In Progress changelog entry for Effects says where Effects now live (fragment, not a direct edit).
- [ ] Frames: `.scratch/frames/effects-tab-light.png` and `.scratch/frames/effects-tab-dark.png` at 1280 wide, and `.scratch/frames/effects-tab-mobile.png` at 390 wide, each with one Effect selected.

For you: the Effects tab on `#dev?modal=worldEditor&tab=effects`; check that Profile, Changes and Scripts split the fields the way you want.
