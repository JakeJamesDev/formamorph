# 02: Accept Three New Request Types on the Server

Status: ready-for-human
Base: 8a4eef4
Blocked by: None (can start immediately)
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: low
Model rationale: It adds names to one fixed list, as the `skillUses` entry did, and the server suite checks the result.
Spec: `docs-internal/specs/locked-prompt-chips/spec.md` ("Helper prompts")

## What to build

The app will send three new request types: `itemDescription`, `playerDescription` and `aiDescription`. The server keeps a fixed list and stores an unknown type as empty.

- Add the three names to the list.
- Keep `descriptionBridge`, because older apps send it.
- Every place that reads the list handles the new names: usage rows, the cost breakdown and its groups, and the paid-state import.
- The server must be deployed before the app release that sends these types. Say so in the landing note.

## Acceptance criteria

- [x] A request with each new type stores that type in its usage row. (test: is stored for a known type, and null for an absent or unknown one, `tests/hostedAiBreakdown.test.js`)
- [x] The usage breakdown returns each new type under its own name. (test: reports each description type under its own name, `tests/hostedAiBreakdown.test.js`)
- [x] A request with `descriptionBridge` or `inventory` is stored as before. (same header test, both types, `tests/hostedAiBreakdown.test.js`)
- [x] An unknown type is still stored as empty. (same header test, `notAType`, `tests/hostedAiBreakdown.test.js`)

For you: deploy the server before the app release that holds tickets 12 and 13.

## Landed

The three types are on `PROMPT_TYPES`. Every server reader uses that list: usage rows, refusal rows, the breakdown and the paid-run check. The server has no type groups.

Also in this commit: `tests/bootSchema.test.js` now expects the 1 January 2027 privacy policy date. `8a4eef4` changed the policy and left this test red on main. The spec session approved the fix.

Review: own read, not two agents (under 100 changed lines, effort low).

**Deploy the server before the app release that sends these types.**

**Not verified**
- Nothing.

**For you**
- For you: deploy the server before the app release that holds tickets 12 and 13.
- The test "is stored for a known type..." runs 176 ms against a 100 ms limit. It sends 12 requests. No timing miss is open.
