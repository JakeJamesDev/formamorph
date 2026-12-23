# 09: Server Books Skill Uses as Its Own Call

Status: ready-for-human
Base: 99c79cb
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: low
Model rationale: No named risk: one entry in a closed list plus its test, copying Item Pick's server ticket.
Spec: `docs-internal/specs/skills/spec.md` (Skill pass; R48)

Repo: FormamorphServer

Deploys before the client release that sends the Skill pass (ticket 04).

## What to build

The hosted proxy knows `skillUses` as a prompt type. Formamorph AI usage books each Skill pass under its own type, not as a request with no type.

## Acceptance criteria

- [x] `skillUses` is in the server's prompt type list, and its test covers it. Test "holds the 27 prompt types".
- [x] A request sent with `X-Formamorph-Prompt-Type: skillUses` stores that type in usage. Test "is stored for a known type…".

## Landed

My own read replaced the two review agents: the diff is under 100 lines and the effort is low.

**Not verified**

- Nothing.

**For you**

- Deploy the server before the client release that sends the Skill pass (ticket 04).
