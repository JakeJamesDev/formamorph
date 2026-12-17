# 03: Server Books the Stat Pick as Its Own Call

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: low
Model rationale: No named risk: one entry in a closed list plus its test, copying the existing prompt types.

Repo: FormamorphServer. Deploys before the client release that sends the Stat Pick.

## What to build

The hosted proxy knows `statPick` as a prompt type. Formamorph AI usage books each pick under its own type, not "other", and the live:hosted-ai runner accepts it.

## Acceptance criteria

- [ ] `statPick` is in the server's prompt type list, and its test covers it.
- [ ] A request sent with `X-Formamorph-Prompt-Type: statPick` stores that type in usage.
- [ ] `npm run live:hosted-ai` accepts a body whose prompt type is `statPick`.
