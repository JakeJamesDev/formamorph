# 02: Accept Three New Request Types on the Server

Status: ready-for-agent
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

- [ ] A request with each new type stores that type in its usage row.
- [ ] The usage breakdown returns each new type under its own name.
- [ ] A request with `descriptionBridge` or `inventory` is stored as before.
- [ ] An unknown type is still stored as empty.

For you: deploy the server before the app release that holds tickets 12 and 13.
