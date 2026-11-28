# 01: Content Size Header

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: low
Repo: FormamorphServer
Spec: `docs-internal/specs/community-download-progress/spec.md` in formamorph (Server)

Model rationale: one handler and one CORS line, with a byte-length test.

## What to build

`GET /api/worlds/:id/content` sends `X-Content-Size`, the byte length of the uncompressed JSON body. CORS exposes the header.

## Acceptance criteria

- [ ] A 200 from the content route carries `X-Content-Size` equal to the byte length of the body it sent. The test content holds a multi-byte character.
- [ ] The body bytes are unchanged from today's `res.json` output.
- [ ] A 403 or 404 from the route carries no `X-Content-Size`.
- [ ] CORS `exposedHeaders` includes `X-Content-Size`, proved by a cross-origin request in a test.
- [ ] Deploy log in `docs-internal/server.md` records the deploy and a live gzip request that shows the header.
