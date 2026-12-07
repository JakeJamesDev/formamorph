# 01: Server Window Fit Contract

Status: ready-for-human
Base: d558c3c
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high because it adds a schema step and rebuilds a unique key on a live table (the migration rule); Opus is the default.
Repo: FormamorphServer

## What to build

The server gives the client everything it needs to count a prompt the way the server does, and records which pass overflows. Shipped clients see no change.

- **Hosted state:** carries the admin token ratio next to the window and margin, in the ready state and in the null state, and says whether a tier with a larger window exists above the account's tier.
- **Window refusal:** a `window_exceeded` body adds the server's estimate and the ratio it used, next to the window. The message is unchanged.
- **Prompt type on refusals:** window refusals record the prompt type from the request header. A new schema step adds the column with an empty-string default and rebuilds the refusal totals' unique key to include it. None is stored as the empty string, never NULL. `narratedMove` joins the server's prompt type list.
- **Daily Summary:** adds the day's window refusals by prompt type.
- **Shared fixture:** a file of request bodies (messages with text parts, content parts, tool calls, echoed reasoning, `cache_control`, tools with extra keys) with each one's expected estimate at a stated ratio. The server test runs each body through the upstream body builder and the prompt count. The test pins the fixture's content hash. Ticket 02 copies the same file into the client.

## Acceptance criteria

- [x] The hosted state, ready and null, carries the ratio and the larger-tier flag; the largest tier reports no larger tier. `hostedAiState.test.js` › the window fit fields.
- [x] A window refusal's body carries the estimate and the ratio, and the window as before. `hostedAiMetering.test.js` › the window; `hostedAiRefusals.test.js` › window refusals by prompt type.
- [x] Two window refusals of one prompt type, one user, one day merge into one total of 2; a refusal with no prompt type stores the empty string and merges too. `hostedAiRefusals.test.js` merge and none-merge tests.
- [x] The schema step runs on a database that already has the refusal table, and the boot-schema drift test passes. `hostedAiRefusals.test.js` › the hostedRefusalPromptType schema step; `bootSchema.test.js` green.
- [x] A `narratedMove` refusal records `narratedMove`. `hostedAiRefusals.test.js`.
- [x] The daily Summary lists window refusals by prompt type. `summaryDaily.test.js` › lists the day's window refusals by prompt type.
- [x] The fixture test passes through the real upstream body builder, and fails when the fixture changes without the pin. `hostedWindowFit.test.js` posts each body to the proxy and reads the 413 estimate; a one-byte fixture edit turned the pin test red.
- [x] Each guard bites: drop the prompt type from the key, and the merge test goes red; store NULL for none, and the none-merge test goes red. Both mutations run: 15 and 12 red in `hostedAiRefusals.test.js`, restored.
- [x] The server docs that list the hosted state fields and the refusal body are current. README hosted state table and window refusal paragraph, `server.md` Summary table, GLOSSARY Refusal total.

## Landed

**Not verified:** none.

**For you:** none.

Notes for ticket 02:
- Fixture: `tests/fixtures/hostedWindowFit.json`, ratio 3.5, sha256 `435b60f7433d83ddc9a1b6aa80cee5c874589eb6af9fab220c60d8628218ee18`, marked `-text` in `.gitattributes`.
- `largerTier` is false when the account's own tier has no configured window (nothing to compare; the state is then `paused`).
