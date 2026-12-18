# 03: Server Books Item Pick as Its Own Call

Status: ready-for-human
Base: 3dfa2f0
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: low
Model rationale: No named risk: one entry in a closed list plus its test, copying Stat Pick's server ticket.

Repo: FormamorphServer

Deploys before the client release that sends Item Pick.

## What to build

The hosted proxy knows `itemPick` as a prompt type. Formamorph AI usage books each pick under its own type, not "other", and the live:hosted-ai runner accepts it.

## Acceptance criteria

- [x] `itemPick` is in the server's prompt type list, and its test covers it. (`the prompt type list` test, 26 types)
- [x] A request sent with `X-Formamorph-Prompt-Type: itemPick` stores that type in usage. (`the prompt type header` test reads the stored type)

## Landed

Review: own read, not the two agents. The diff is under 100 lines and the effort is low.

**Not verified**: the live:hosted-ai runner against the real provider. It passes `promptType` through with no type list, so it needed no change.

**For you**: nothing.
