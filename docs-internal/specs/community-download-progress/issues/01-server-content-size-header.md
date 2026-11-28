# 01: Content Size Header

Status: ready-for-human
Base: 3e82685
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: low
Repo: FormamorphServer
Spec: `docs-internal/specs/community-download-progress/spec.md` in formamorph (Server)

Model rationale: one handler and one CORS line, with a byte-length test.

## What to build

`GET /api/worlds/:id/content` sends `X-Content-Size`, the byte length of the uncompressed JSON body. CORS exposes the header.

## Acceptance criteria

- [x] A 200 from the content route carries `X-Content-Size` equal to the byte length of the body it sent. The test content holds a multi-byte character. (test "states the byte length of the body it sent", multi-byte listing name; red with `body.length`)
- [x] The body bytes are unchanged from today's `res.json` output. (test "sends compact JSON with the JSON content type"; it also passed on the old `res.json` code; red with indented JSON or no JSON type)
- [x] A 403 or 404 from the route carries no `X-Content-Size`. (the two "sends no size" tests; red with the header set before the checks)
- [x] CORS `exposedHeaders` includes `X-Content-Size`, proved by a cross-origin request in a test. (test "lets a cross-origin reader see it"; red before the change)
- [ ] Deploy log in `docs-internal/server.md` records the deploy and a live gzip request that shows the header.

## Landed

**Not verified**

- Deploy log: not deployed. The deploy waits for the user's order.

**For you**

- Nothing for a player to judge.
