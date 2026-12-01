# 07: Selected World and Entry Flows at App Level

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: world entry spans the menu, the editor and the game, with an imperative handle and several held steps; the move must keep every entry path identical.

## What to build

The selected world, its source-block check, the world-entry flow (traits, cast picks, persona, the Character Customization step, the Introduction, Quick Start) and Community Creations entry (the age gate on every way in, the pending listing, listing requests from other surfaces, the deep-link handoff, the listing and feedback openers) move to App-level owners. Play from the World Editor, the Authoring Tour's Play and Quick Start go through the entry owner, not through a ref into the menu. Closing the editor updates the selected world from the editor's committed world and re-runs the source-block check. The associated-world jump from an imported component now passes the age gate.

## Acceptance criteria

- [ ] Every way into world entry works as today: card Enter World, Quick Start, Play from the editor, the tour's Play, Load. App-shell tests.
- [ ] Closing the editor shows the updated card; Exit Without Saving shows the card as on disk; a source repair clears the card's warning. App-shell tests.
- [ ] Every way into Community Creations asks the age gate first, the associated-world jump included. App-shell test over each path.
- [ ] A notification, a deep link and a locked Supporter Mascot open Community Creations on their listing. App-shell tests.
- [ ] The menu holds no ref the entry flow or a closing surface needs.
- [ ] Changelog fragment written for the associated-world age gate.
