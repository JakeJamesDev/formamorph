# 10: Russian Mail And Notices

Status: ready-for-agent
Blocked by: 08, 09
Repo: FormamorphServer
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Runs the same draft step as ticket 09 on a small catalog with the approved term list; the step's checks and the request tests check it.

## What to build

A Russian account gets mail and inbox notices in Russian.

- Draft the server catalog in Russian through the catalog tooling, with the term list approved in ticket 09.
- Drafted strings are marked draft like the client's.

## Acceptance criteria

- [ ] `missing` prints an empty list for the server namespace in Russian.
- [ ] A request test: an account with language `ru` gets the Russian verification mail; an account with no language and a Russian request gets it too.
