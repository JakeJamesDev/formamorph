# 03: Paid Smoke Story

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

Runs a built harness; judgment is in reading the result.

## What to build

This runs whatever ticket 01's verdict says: the effort stops early only when neither shows a saving (Q24).

One stored story on Formamorph AI through the capped ledger, to check the cost model against billed cost (Q24).

- Refresh the local copy of the hosted settings, and check that the server's reasoning setting matches what production sends for the selector.
- Send, in production order with realistic gaps: the real selector and summary requests of one 50-turn story, and each arm's full narration and planner requests at checkpoints with a 1-token reply.
- Compare billed cost with the model's two bounds. Report cached share by request type.
- Project the full run. If it does not fit the cap, list which stories and checkpoints to keep (Q25).
- Spend limit for this ticket: $0.30 of the shared $2. Ask the user before the first paid call.

Mark: net billed cost per turn falls. The ticket ends with a `## Verdict` section: pass or fail against its mark, the numbers, and what they do not show. On a fail, the landing message to the spec session says so in its first words. If this and ticket 01 both fail, say that the effort stops here.

From ticket 02's landing:

- Start the saved total once with `--new-ledger`, after the user approves the spend. Hold $0.30 with `--cap 0.30`, which reads the saved total.
- Put `"stream": false` in the 1-token bodies. A streamed token with no text is sent twice and can bill twice.
- Check `costClass` before comparing costs: an `ok` row can carry its worst case.

Ticket 01's result turns on the cached share and on the cached price. Report both, and say which of its bounds the bill is nearer.

## Acceptance criteria

- [ ] The user approved the spend before the first paid call
- [ ] The ledger shows the total spent, under $0.30
- [ ] Billed cost per request type and arm is compared with ticket 01's bounds
- [ ] The full run's projection and sample are written down
- [ ] The ticket has its `## Verdict`
