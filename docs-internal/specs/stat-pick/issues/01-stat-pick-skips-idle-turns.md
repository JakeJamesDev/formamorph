# 01: Stat Pick Skips the Stats Pass on Idle Turns

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Named risk: adds new prompt text and a new pass that gates the stat pass in the turn runner; only probe numbers can judge it.

## What to build

A turn that moves no stat sends no stat pass. After the narration, the Stat Pick reads the narration and the stat request's readings (no Game World block) and names the stats the turn moved. An empty pick marks the stat pass not due for that turn, its tool offer included. Every other outcome (a pick, an unreadable reply, a failed call) sends today's full stat pass (spec Q5). Ticket 02 narrows the stat pass to the pick.

- The pick prompt is an editable default beside the Stats prompt, with its own prompt group entry, its own sampler pins and its own request type, so it shows as its own call.
- The reply is a list of `Owner/Stat` ids resolved against the stat request snapshot. The reader accepts `/`, ` - ` and `:` between owner and stat. A yes/no per stat form is out (spec, Implementation Decisions).
- The pick is due exactly when the stat pass is due. It covers every owner the stat pass covers.
- The stat re-roll runs the pick as the live turn does.
- The probe harness reads the app's pick prompt rather than its own copy.

## Acceptance criteria

- [ ] Through the turn runner with a fake request adapter: an empty pick sends no stat request; a non-empty pick sends the full stat request; an unreadable reply sends the full stat request; a failed pick call sends the full stat request; stat updates off sends no pick request; a pick naming only a fully locked stat still sends the stat request.
- [ ] The pick prompt appears in the prompt settings and an edit to it reaches the pick request.
- [ ] The AI context line shows the pick as its own call.
- [ ] Probe numbers for the pick prompt, no world text, on the cloud default (5+ runs, in-batch control) and on the hosted 31B through `npm run live:hosted-ai`: changed turns let through and idle turns skipped, on the bundled cases and the community cases. The spec's Further Notes get the cloud row.
- [ ] Changelog line and the prompt-settings docs updated.

For you: play a few idle turns and a few stat-moving turns on Formamorph AI and check the AI context line shows a pick and, on idle turns, no Stats call.
