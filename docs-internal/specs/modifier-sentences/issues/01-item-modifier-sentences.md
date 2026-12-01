# 01: Item Modifier Sentences

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: builds the shared sentence row and two new Design System patterns that tickets 04 and 05 reuse.

## What to build

An item's Modifiers read as sentences, per the prototype's variant F (the spec's Prototype section; branch `prototype/item-changes`). Each row is one sentence of Sentence Tokens, led by a When token, grouped by When with space between groups. "Add a modifier…" ends the list and opens the When-then-kind menu. Each sentence ends with the quiet trash button. The item panel's tab is named Modifiers with the TrendingUpDown icon.

This ticket owns the shared sentence row (with an optional lead and a form with no When) and the quiet trash button. Tickets 04 and 05 use them, so build them for a trait list and an Option value's stat list to plug in.

## Acceptance criteria

- [x] Each kind reads in the spec's form: stat "modify <stat>[ facet] by <+n>", trait "give <trait>", Apply Effect "apply <Effect> at full power" or "at power <n>", Body "set the Body to <Body>"; rows that act once add "for <duration>". An unset token reads as its noun. (`reads each kind as a sentence…`, `reads an unset token as its noun`; "permanently" per ruling)
- [x] Rows sort by When (While Equipped, While Owned, On First Obtain, After Use) with space between groups, no header and no divider. An empty item shows "No modifiers yet". (`sorts rows by When…`, `shows "No modifiers yet"…`; frames)
- [x] The When token moves a row; a move to a When that acts all the time drops its duration. (`moves a row by its When token…`, `keeps a duration…`; a Body row can't move into a When that has one, `refuses to move a Body row…`)
- [x] "Add a modifier…" opens the four Whens with their hints, then the kinds with a Back row. Add Effect is disabled with "No Effects yet" and a link to the Effects tab when the world has none. Add Body shows only with a Body and is refused for a second Body row in one When. (five Add-menu tests in ItemModifiersField.test.tsx; WorldEditor.effectsTab link test)
- [x] The trash button has no outline, a muted icon that turns destructive on hover, and an inset focus ring. (`QuietTrashButton` classes; showcase `quiet-trash-button`)
- [x] The item tab reads Modifiers with the TrendingUpDown icon; old deep links, dev-routes and search still open it. (tab value stays `effects` per ruling; useWorldItemsAdapter tab-name test; surfaceMap anchor moved to `#modifiers`)
- [x] History frames keep their field paths: undo, Reveal Origin and search reach each token's field. (`frames each token under its row field…` checks `modifiers/<id>/<field>` on each token; the When token adds `modifiers/<id>/when`)
- [x] Item modifiers field tests cover each line above, and a guard is proved to bite. (17 tests; reinstated three bugs: duration kept on move, second Body allowed in the Add menu, Body move into a full When; each turned one test red)
- [x] Design-System.md gains Modifier Sentences and the quiet trash button, each with a showcase route. (`#dev?modal=designSystem&tab=modifier-sentences`, `…&tab=quiet-trash-button`; DOM read of the sentences)
- [x] World-Editor-Items and World-Editor-Effects' item-row wording follow; copy passes the Writing Guide. (Modifiers section rewritten; "for good" replaced by "permanently")
- [x] Frames: `.scratch/frames/item-modifier-sentences-dark-1280.png` and `.scratch/frames/item-modifier-sentences-light-1280.png`, an item with rows in three Whens. (showcase reference, Wolf Charm)
- [x] Changelog fragment written.

For you: the sentence wording and the Add menu on a real world's items (Sunmeadow), both themes.

## Landed

**Not verified**

- None. The frames come from the showcase reference, not a real world's item; the For-you line below covers that.

**For you**

- For you: the sentence wording and the Add menu on a real world's items (Sunmeadow), both themes.
- The Add menu's hint rows and the token popovers: the browser pane caught the menu mid-animation, so judge the open state in the app (`#dev?modal=designSystem&tab=modifier-sentences`).

**Notes for 04 and 05**

- `useModifierWorld` (`src/managers/modifierWorld.tsx`) now feeds `StatSelect`, `TraitSelect`, `BodySelect` and `useStatOwners`, so the showcase runs on a fixed world without storage. `ModifierRowsEditor` still reads names through game data until 04 replaces it.
- `ModifierSentence` takes `list` (the history field, default `modifiers`) and `statToken` (text and editor). Ticket 05's Option stat changes have no `id`, store `value` not `amount`, and allow a `starting` part, so 05 needs an adapter to a stat row shape.
