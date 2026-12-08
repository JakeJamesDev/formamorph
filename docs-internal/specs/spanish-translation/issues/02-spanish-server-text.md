# 02: Spanish Server Text

Status: ready-for-agent
Blocked by: 01
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Copies Russian ticket 10: the same draft step on the small server catalog with the approved term list; the step's checks and the server's request tests check it.

## What to build

Account mail and inbox notices go out in Spanish for an account whose Account Language is Spanish, or a request whose language is Spanish.

- Draft the server catalog's `server` namespace for `es` through the catalog tooling, with the approved term list and «tú» (Q3).
- The Spanish `server.json` and its status file land in FormamorphServer. No server code changes.

## Acceptance criteria

- [ ] `node scripts/catalog/cli.mjs missing` (run from the formamorph checkout) prints an empty list for `es` on both roots.
- [ ] Every Spanish plural key in the server catalog holds `one`, `many` and `other`.
- [ ] The server's existing mail and notice tests pass with the Spanish catalog present.

For you: deploy the server after the landing, so Spanish mail goes out.
