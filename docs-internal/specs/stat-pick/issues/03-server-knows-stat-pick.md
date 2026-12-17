# 03: Server Books the Stat Pick as Its Own Call

Status: ready-for-human
Base: 14248d5
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: low
Model rationale: No named risk: one entry in a closed list plus its test, copying the existing prompt types.

Repo: FormamorphServer

Deploys before the client release that sends the Stat Pick.

## What to build

The hosted proxy knows `statPick` as a prompt type. Formamorph AI usage books each pick under its own type, not "other", and the live:hosted-ai runner accepts it.

## Acceptance criteria

- [x] `statPick` is in the server's prompt type list, and its test covers it. Test: "holds the 25 prompt types".
- [x] A request sent with `X-Formamorph-Prompt-Type: statPick` stores that type in usage. Test: "is stored for a known type, and null for an absent or unknown one".
- [ ] `npm run live:hosted-ai` accepts a body whose prompt type is `statPick`. Not run live.

## Landed

Review: own read, not the two agents (10 changed lines, effort low). Gates: `npm test` passed in 58.9 s.

**Not verified**
- `npm run live:hosted-ai` with a `statPick` request: not run. The runner has no type list of its own; it sends the header and the server list decides. The live run bills the testing key.

**For you**
- None.
