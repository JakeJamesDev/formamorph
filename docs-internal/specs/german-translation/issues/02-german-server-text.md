# 02: German Server Text

Status: ready-for-agent
Blocked by: 01
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Copies Spanish ticket 02: the same draft step on the small server catalog with the approved term list; the step's checks and the server's request tests check it. Its `For you:` line is a deploy step, not a hidden result, so it stays medium.

## What to build

Account mail and inbox notices go out in German for an account whose Account Language is German, or a request whose language is German.

- Draft the server catalog's `server` namespace for `de` through the catalog tooling, with the approved term list and «du» (Q3).
- The German `server.json` and its status file land in FormamorphServer. No production server code changes.
- A German mail request test joins the Russian and Spanish ones: a `de` account, a `de-AT` request, English stays English.

## Acceptance criteria

- [ ] `node scripts/catalog/cli.mjs missing` (run from the formamorph checkout) prints an empty list for `de` on both roots.
- [ ] The server's existing mail and notice tests pass with the German catalog present.
- [ ] The German mail test fails with the German server catalog moved away.

For you: deploy the server after the landing, so German mail goes out.
