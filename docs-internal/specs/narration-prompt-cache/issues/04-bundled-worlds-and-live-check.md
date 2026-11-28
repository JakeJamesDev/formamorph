# 04: Bundled Worlds and Live Check

Status: ready-for-agent
Blocked by: 02, 03
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium

Model rationale: the world edits follow the pattern that 02 sets, and the live check reads numbers from an existing tool.

## What to build

Players of the bundled worlds get the same saving. Each bundled world that ships its own narration prompt gets the reorder from 02 by hand, through the bundled-worlds skill. Then one live multi-turn session goes through Formamorph AI on the testing key. It uses the server checkout's live hosted run with a captured narration body per turn, and reads the cached tokens of each turn.

## Acceptance criteria

- [ ] Every bundled world with its own narration prompt holds its changing chips in the User Message, and its System Prompt renders the same across two turns that differ in scene.
- [ ] The world probe passes for each changed world. Results are in the ticket.
- [ ] A live run of at least five consecutive turns on the testing key shows the cached tokens of each turn after the first. The narration cache share for the run is in the ticket, beside the 35% baseline from the spec.

For you: after release, compare narration cache share by client version in the server's usage report against the spec's proposed 70% bar.
