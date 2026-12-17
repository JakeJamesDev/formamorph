# 02: Stats Pass Holds Only the Picked Stats

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: changes what the stat pass prompt carries (its readings and schema) on every stat-moving turn; only probe numbers can judge it.

## What to build

When the Stat Pick names stats, the stat pass asks about those stats only. The stat request builds with `omit` holding every stat the pick didn't name, so its readings and its response schema narrow together. The stat pass prompt text stays the shipped one (spec Q6).

- The text stat pass narrows the same way, to the picked player and global stats.
- A world with a Script Tool for stats still gets the tool offer on a narrowed stat pass, exactly as today.
- A picked fully locked stat stays in the narrowed request (spec Q3).
- The Inventory pass's currency omit still applies on top of the pick.

## Acceptance criteria

- [ ] Through the turn runner with a fake request adapter: a one-stat pick sends a stat request whose readings and schema hold that stat only; a pick across two owners keeps both owners' picked stats and their owner keys; the text-pass form lists only the picked stats; a tool world's narrowed request still offers its tools.
- [ ] End-to-end probe numbers (pick plus narrowed stat pass against today's full stat pass) on the cloud default (5+ runs, in-batch control) and on the hosted 31B: gold cells found, invented changes, sign errors, input and output tokens, on the bundled cases and the community cases. Bar: no gold cell lost against the full pass on the 31B, and cloud exact-match within its batch noise of today's.
- [ ] The spec's Further Notes get the bundled end-to-end row.
- [ ] Changelog entry folded into ticket 01's.

For you: check a stat-moving turn on Formamorph AI changes the same stats as before, and that the Stats call in the AI context line is smaller.
