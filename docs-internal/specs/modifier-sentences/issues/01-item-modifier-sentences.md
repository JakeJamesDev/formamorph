# 01: Item Modifier Sentences

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: builds the shared sentence row and two new Design System patterns that tickets 04 and 05 reuse.

## What to build

An item's Modifiers read as sentences, per the prototype's variant F (the spec's Prototype section; branch `prototype/item-changes`). Each row is one sentence of Sentence Tokens, led by a When token, grouped by When with space between groups. "Add a modifier…" ends the list and opens the When-then-kind menu. Each sentence ends with the quiet trash button. The item panel's tab is named Modifiers with the TrendingUpDown icon.

This ticket owns the shared sentence row (with an optional lead and a form with no When) and the quiet trash button. Tickets 04 and 05 use them, so build them for a trait list and an Option value's stat list to plug in.

## Acceptance criteria

- [ ] Each kind reads in the spec's form: stat "modify <stat>[ facet] by <+n>", trait "give <trait>", Apply Effect "apply <Effect> at full power" or "at power <n>", Body "set the Body to <Body>"; rows that act once add "for <duration>". An unset token reads as its noun.
- [ ] Rows sort by When (While Equipped, While Owned, On First Obtain, After Use) with space between groups, no header and no divider. An empty item shows "No modifiers yet".
- [ ] The When token moves a row; a move to a When that acts all the time drops its duration.
- [ ] "Add a modifier…" opens the four Whens with their hints, then the kinds with a Back row. Add Effect is disabled with "No Effects yet" and a link to the Effects tab when the world has none. Add Body shows only with a Body and is refused for a second Body row in one When.
- [ ] The trash button has no outline, a muted icon that turns destructive on hover, and an inset focus ring.
- [ ] The item tab reads Modifiers with the TrendingUpDown icon; old deep links, dev-routes and search still open it.
- [ ] History frames keep their field paths: undo, Reveal Origin and search reach each token's field.
- [ ] Item modifiers field tests cover each line above, and a guard is proved to bite.
- [ ] Design-System.md gains Modifier Sentences and the quiet trash button, each with a showcase route.
- [ ] World-Editor-Items and World-Editor-Effects' item-row wording follow; copy passes the Writing Guide.
- [ ] Frames: `.scratch/frames/item-modifier-sentences-dark-1280.png` and `.scratch/frames/item-modifier-sentences-light-1280.png`, an item with rows in three Whens.
- [ ] Changelog fragment written.

For you: the sentence wording and the Add menu on a real world's items (Sunmeadow), both themes.
